import { createClient } from "redis";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { inMemoryRateLimiter, redisRateLimiter, type RedisEvalClient } from "../../src/lib/rate-limit.js";
import { setupApp } from "../helpers/app.js";

const T0 = Date.parse("2026-11-26T00:00:45Z"); // 15 detik sebelum window berikutnya
const WINDOW_START = Date.parse("2026-11-26T00:00:00Z");

/** Redis palsu: menghitung per key seperti INCR. */
function fakeRedis() {
  const counts = new Map<string, number>();
  const calls: { keys: string[]; arguments: string[] }[] = [];
  const client: RedisEvalClient = {
    eval: (_script, options) => {
      calls.push(options);
      const key = options.keys[0] ?? "";
      const next = (counts.get(key) ?? 0) + 1;
      counts.set(key, next);
      return Promise.resolve(next);
    },
  };
  return { client, calls };
}

const failing = (err: Error): RedisEvalClient => ({ eval: () => Promise.reject(err) });
const hanging: RedisEvalClient = { eval: () => new Promise(() => undefined) };

describe("redisRateLimiter (client palsu)", () => {
  it("menghitung per window dan memberi remaining/Retry-After", async () => {
    const { client } = fakeRedis();
    const limiter = redisRateLimiter(client, { fallback: inMemoryRateLimiter(), onDegraded: () => undefined });
    expect(await limiter.hit("key-1", 2, T0)).toEqual({ allowed: true, limit: 2, remaining: 1, retryAfterSeconds: 15 });
    expect(await limiter.hit("key-1", 2, T0)).toMatchObject({ allowed: true, remaining: 0 });
    expect(await limiter.hit("key-1", 2, T0)).toMatchObject({ allowed: false, remaining: 0 });
  });

  it("key memuat prefix, id API key, dan awal window; TTL relatif = sisa window + 1 detik", async () => {
    const { client, calls } = fakeRedis();
    const limiter = redisRateLimiter(client, { fallback: inMemoryRateLimiter(), onDegraded: () => undefined });
    await limiter.hit("3f1c2b8e-uuid", 5, T0);
    expect(calls).toEqual([
      { keys: [`idnkit:rl:3f1c2b8e-uuid:${String(WINDOW_START)}`], arguments: ["16000"] },
    ]);
  });

  it("window baru memakai key baru", async () => {
    const { client } = fakeRedis();
    const limiter = redisRateLimiter(client, { fallback: inMemoryRateLimiter(), onDegraded: () => undefined });
    await limiter.hit("k", 1, T0);
    expect((await limiter.hit("k", 1, T0)).allowed).toBe(false);
    expect((await limiter.hit("k", 1, T0 + 15_000)).allowed).toBe(true);
  });

  it.each([
    ["Redis error", failing(new Error("ECONNREFUSED")), "Error"],
    ["balasan tak terduga", { eval: () => Promise.resolve("bukan angka") }, "TypeError"],
  ])("%s → cadangan in-memory dipakai, onDegraded dipanggil", async (_label, client, errorName) => {
    const degraded: string[] = [];
    const limiter = redisRateLimiter(client, {
      fallback: inMemoryRateLimiter(),
      onDegraded: (err) => degraded.push((err as Error).name),
    });
    expect((await limiter.hit("k", 1, T0)).allowed).toBe(true);
    // Cadangan tetap membatasi.
    expect((await limiter.hit("k", 1, T0)).allowed).toBe(false);
    expect(degraded[0]).toBe(errorName);
  });

  it("Redis lambat → timeout lalu cadangan, tanpa menunggu lama", async () => {
    const degraded: string[] = [];
    const limiter = redisRateLimiter(hanging, {
      fallback: inMemoryRateLimiter(),
      timeoutMs: 20,
      onDegraded: (err) => degraded.push((err as Error).name),
    });
    const started = performance.now();
    expect((await limiter.hit("k", 1, T0)).allowed).toBe(true);
    expect(performance.now() - started).toBeLessThan(500);
    expect(degraded).toEqual(["RedisTimeoutError"]);
  });

  it("log degradasi dibatasi frekuensinya", async () => {
    let count = 0;
    const limiter = redisRateLimiter(failing(new Error("down")), {
      fallback: inMemoryRateLimiter(),
      errorLogIntervalMs: 10_000,
      onDegraded: () => count++,
    });
    for (let i = 0; i < 5; i++) await limiter.hit("k", 100, T0 + i * 1000);
    expect(count).toBe(1);
    await limiter.hit("k", 100, T0 + 10_000);
    expect(count).toBe(2);
  });

  it("dipakai oleh app: header rate limit dan 429 seperti biasa", async () => {
    const { client } = fakeRedis();
    const ctx = setupApp({
      rateLimitPerMinute: 1,
      now: () => new Date(T0),
      rateLimiter: redisRateLimiter(client, { fallback: inMemoryRateLimiter(), onDegraded: () => undefined }),
    });
    const body = JSON.stringify({ nik: "3171014501900001" });
    const ok = await ctx.post("/v1/nik/parse", body);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("X-RateLimit-Remaining")).toBe("0");
    const limited = await ctx.post("/v1/nik/parse", body);
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBe("15");
  });
});

const redisUrl = process.env.TEST_REDIS_URL;

// Butuh Redis: `pnpm db:up` (lokal) atau service redis (CI).
describe.skipIf(!redisUrl)("redisRateLimiter (integrasi Redis)", () => {
  const client = createClient({ url: redisUrl ?? "" });
  const adapter: RedisEvalClient = { eval: (script, options) => client.eval(script, options) };
  const newInstance = () =>
    redisRateLimiter(adapter, { fallback: inMemoryRateLimiter(), onDegraded: () => undefined, timeoutMs: 1_000 });

  beforeAll(async () => {
    await client.connect();
  });
  beforeEach(async () => {
    await client.flushDb();
  });
  afterAll(async () => {
    await client.close();
  });

  it("dua instance berbagi hitungan yang sama", async () => {
    const a = newInstance();
    const b = newInstance();
    expect((await a.hit("shared", 2, T0)).allowed).toBe(true);
    expect((await b.hit("shared", 2, T0)).allowed).toBe(true);
    expect((await a.hit("shared", 2, T0)).allowed).toBe(false);
    expect((await b.hit("shared", 2, T0)).allowed).toBe(false);
  });

  it("atomik: dari 50 request bersamaan, tepat sebanyak limit yang lolos", async () => {
    const instances = [newInstance(), newInstance(), newInstance()];
    const results = await Promise.all(
      Array.from({ length: 50 }, (_, i) => (instances[i % instances.length] ?? newInstance()).hit("burst", 10, T0)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(10);
  });

  it("key diberi TTL relatif: sisa window + 1 detik", async () => {
    await newInstance().hit("ttl", 5, T0);
    const ttl = await client.pTTL(`idnkit:rl:ttl:${String(WINDOW_START)}`);
    expect(ttl).toBeGreaterThan(15_000);
    expect(ttl).toBeLessThanOrEqual(16_000);
  });

  it("tetap membatasi walau jam aplikasi jauh tertinggal dari jam Redis", async () => {
    // T0 berada di masa lalu bagi Redis; dengan PEXPIREAT key akan langsung hilang.
    const limiter = newInstance();
    expect((await limiter.hit("skew", 1, T0)).allowed).toBe(true);
    expect((await limiter.hit("skew", 1, T0)).allowed).toBe(false);
  });
});
