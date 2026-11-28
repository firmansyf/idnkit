import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey, isWellFormedApiKey } from "../../src/lib/api-keys.js";
import { inMemoryRateLimiter } from "../../src/lib/rate-limit.js";
import { expectProblem, setupApp, TEST_NOW } from "../helpers/app.js";

const NIK_BODY = JSON.stringify({ nik: "3171014501900001" });

describe("api key", () => {
  it("generateApiKey: format, hash SHA-256, prefix", () => {
    const { key, hash, prefix } = generateApiKey();
    expect(key).toMatch(/^idk_[A-Za-z0-9_-]{43}$/);
    expect(isWellFormedApiKey(key)).toBe(true);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashApiKey(key));
    expect(prefix).toBe(key.slice(0, 12));
    expect(generateApiKey().key).not.toBe(key);
  });

  it.each(["", "idk_", "idk_short", `sk_${"a".repeat(43)}`, `idk_${"a".repeat(42)}!`, `idk_${"a".repeat(44)}`])(
    "isWellFormedApiKey(%j) = false",
    (key) => {
      expect(isWellFormedApiKey(key)).toBe(false);
    },
  );
});

describe("auth middleware", () => {
  it("key valid → 200", async () => {
    const { post } = setupApp();
    expect((await post("/v1/nik/parse", NIK_BODY)).status).toBe(200);
  });

  it.each([
    ["tanpa header", undefined],
    ["skema bukan Bearer", "Basic dXNlcjpwYXNz"],
    ["Bearer kosong", "Bearer "],
    ["token dengan spasi", "Bearer a b"],
  ])("%s → 401 + WWW-Authenticate", async (_label, authorization) => {
    const { app } = setupApp();
    const res = await app.request("/v1/nik/parse", {
      method: "POST",
      body: NIK_BODY,
      headers: { "Content-Type": "application/json", ...(authorization ? { Authorization: authorization } : {}) },
    });
    await expectProblem(res, 401, "/problems/unauthorized");
    expect(res.headers.get("WWW-Authenticate")).toBe('Bearer realm="idnkit"');
  });

  it("skema bearer tidak peka huruf besar/kecil", async () => {
    const { post, key } = setupApp();
    expect((await post("/v1/nik/parse", NIK_BODY, { Authorization: `bearer ${key}` })).status).toBe(200);
  });

  it("key tidak dikenal → 401", async () => {
    const { post } = setupApp();
    const res = await post("/v1/nik/parse", NIK_BODY, { Authorization: `Bearer ${generateApiKey().key}` });
    await expectProblem(res, 401, "/problems/unauthorized");
  });

  it("key dicabut → 401", async () => {
    const ctx = setupApp();
    const revoked = ctx.keys.add({ revoked: true });
    const res = await ctx.post("/v1/nik/parse", NIK_BODY, { Authorization: `Bearer ${revoked.key}` });
    await expectProblem(res, 401, "/problems/unauthorized");
  });

  it("key salah bentuk tidak memicu lookup DB", async () => {
    let lookups = 0;
    const { post } = setupApp({
      apiKeys: {
        findByHash: () => {
          lookups++;
          return Promise.resolve(null);
        },
      },
    });
    await post("/v1/nik/parse", NIK_BODY, { Authorization: "Bearer not-a-key" });
    expect(lookups).toBe(0);
  });

  it("key tidak dipantulkan di respons maupun log", async () => {
    const ctx = setupApp();
    const bogus = generateApiKey().key;
    const bad = await ctx.post("/v1/nik/parse", NIK_BODY, { Authorization: `Bearer ${bogus}` });
    const ok = await ctx.post("/v1/nik/parse", NIK_BODY);
    expect(await bad.text()).not.toContain(bogus);
    expect(await ok.text()).not.toContain(ctx.key);
    const logs = JSON.stringify(ctx.logs);
    expect(logs).not.toContain(bogus);
    expect(logs).not.toContain(ctx.key);
  });

  it("route /v1 tak dikenal tanpa key → 401 (tidak membocorkan daftar route)", async () => {
    const { app } = setupApp();
    await expectProblem(await app.request("/v1/tidak-ada"), 401, "/problems/unauthorized");
  });

  it("DB error saat lookup → 500, tanpa detail", async () => {
    const { post, logs } = setupApp({
      apiKeys: { findByHash: () => Promise.reject(new Error("connection refused")) },
    });
    const problem = await expectProblem(await post("/v1/nik/parse", NIK_BODY), 500, "/problems/internal-error");
    expect(problem.detail).toBeUndefined();
    expect(logs).toContainEqual(expect.objectContaining({ event: "unhandled_error", error_name: "Error" }));
  });

  it("access log mencatat api_key_id", async () => {
    const { post, logs, apiKey } = setupApp();
    await post("/v1/nik/parse", NIK_BODY);
    expect(logs).toContainEqual(expect.objectContaining({ event: "request", api_key_id: apiKey.id, status: 200 }));
  });
});

describe("rate limit", () => {
  it("header limit/remaining di setiap respons terautentikasi", async () => {
    const { post } = setupApp({ rateLimitPerMinute: 3 });
    const remaining: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const res = await post("/v1/nik/parse", NIK_BODY);
      expect(res.status).toBe(200);
      expect(res.headers.get("X-RateLimit-Limit")).toBe("3");
      remaining.push(res.headers.get("X-RateLimit-Remaining"));
    }
    expect(remaining).toEqual(["2", "1", "0"]);
  });

  it("melebihi batas → 429 + Retry-After", async () => {
    const { post } = setupApp({ rateLimitPerMinute: 1, now: () => new Date("2026-11-26T00:00:45Z") });
    await post("/v1/nik/parse", NIK_BODY);
    const res = await post("/v1/nik/parse", NIK_BODY);
    await expectProblem(res, 429, "/problems/rate-limited");
    expect(res.headers.get("Retry-After")).toBe("15");
    expect(res.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("header rate limit juga ada di respons error setelah auth", async () => {
    const { post } = setupApp();
    const res = await post("/v1/nik/parse", "{");
    expect(res.status).toBe(400);
    expect(res.headers.get("X-RateLimit-Limit")).toBe("60");
  });

  it("window baru me-reset hitungan", async () => {
    let now = new Date("2026-11-26T00:00:59Z");
    const { post } = setupApp({ rateLimitPerMinute: 1, now: () => now });
    expect((await post("/v1/nik/parse", NIK_BODY)).status).toBe(200);
    expect((await post("/v1/nik/parse", NIK_BODY)).status).toBe(429);
    now = new Date("2026-11-26T00:01:00Z");
    expect((await post("/v1/nik/parse", NIK_BODY)).status).toBe(200);
  });

  it("batas dihitung per API key", async () => {
    const ctx = setupApp({ rateLimitPerMinute: 1 });
    const other = ctx.keys.add({ rateLimitPerMinute: 1 });
    expect((await ctx.post("/v1/nik/parse", NIK_BODY)).status).toBe(200);
    expect((await ctx.post("/v1/nik/parse", NIK_BODY)).status).toBe(429);
    expect((await ctx.post("/v1/nik/parse", NIK_BODY, { Authorization: `Bearer ${other.key}` })).status).toBe(200);
  });

  it("request tanpa auth tidak menghabiskan kuota", async () => {
    const ctx = setupApp({ rateLimitPerMinute: 1 });
    await ctx.app.request("/v1/nik/parse", { method: "POST", body: NIK_BODY });
    expect((await ctx.post("/v1/nik/parse", NIK_BODY)).status).toBe(200);
  });

  describe("inMemoryRateLimiter", () => {
    it("Retry-After dibulatkan ke atas, minimal 1 detik", async () => {
      const limiter = inMemoryRateLimiter();
      const t = Date.parse("2026-11-26T00:00:59.900Z");
      await limiter.hit("k", 1, t);
      expect(await limiter.hit("k", 1, t)).toEqual({ allowed: false, limit: 1, remaining: 0, retryAfterSeconds: 1 });
    });

    it("menyapu window lama saat jumlah key besar", async () => {
      const limiter = inMemoryRateLimiter();
      const t0 = Date.parse("2026-11-26T00:00:00Z");
      for (let i = 0; i <= 10_000; i++) await limiter.hit(`k${String(i)}`, 1, t0);
      // Window berikutnya: penyapuan terjadi, key lama mendapat kuota baru.
      expect((await limiter.hit("k0", 1, t0 + 60_000)).allowed).toBe(true);
      expect((await limiter.hit("k0", 1, t0 + 60_000)).allowed).toBe(false);
    });
  });
});

describe("metering", () => {
  it("mencatat request sukses per key/hari/endpoint/kelas status", async () => {
    const { post, usage, apiKey } = setupApp();
    await post("/v1/nik/parse", NIK_BODY);
    expect(usage.events).toEqual([
      { apiKeyId: apiKey.id, day: TEST_NOW.toISOString().slice(0, 10), endpoint: "/v1/nik/parse", statusClass: "2xx" },
    ]);
  });

  it("mencatat 4xx (validasi & 429), tidak mencatat request tanpa auth", async () => {
    const { app, post, usage } = setupApp({ rateLimitPerMinute: 2 });
    await app.request("/v1/nik/parse", { method: "POST", body: NIK_BODY });
    await post("/v1/nik/parse", "{}");
    await post("/v1/nik/parse", NIK_BODY);
    await post("/v1/nik/parse", NIK_BODY);
    expect(usage.events.map((e) => e.statusClass)).toEqual(["4xx", "2xx", "4xx"]);
  });

  it("mencatat 5xx", async () => {
    const { post, usage } = setupApp({
      now: (() => {
        let calls = 0;
        // Panggilan pertama untuk rate limit, kedua (di handler) melempar.
        return () => {
          calls++;
          if (calls === 2) throw new Error("boom");
          return TEST_NOW;
        };
      })(),
    });
    expect((await post("/v1/nik/parse", NIK_BODY)).status).toBe(500);
    expect(usage.events.map((e) => e.statusClass)).toEqual(["5xx"]);
  });

  it("hari mengikuti UTC", async () => {
    // 2026-11-26 06:00 WIB = 2026-11-25 23:00 UTC
    const { post, usage } = setupApp({ now: () => new Date("2026-11-25T23:00:00Z") });
    await post("/v1/nik/parse", NIK_BODY);
    expect(usage.events[0]?.day).toBe("2026-11-25");
  });

  it("gagal mencatat tidak menggagalkan request; hanya di-log tanpa payload", async () => {
    const { post, logs, apiKey } = setupApp({
      usage: { increment: () => Promise.reject(new TypeError("db down")) },
    });
    const res = await post("/v1/nik/parse", NIK_BODY);
    expect(res.status).toBe(200);
    await new Promise((r) => setImmediate(r));
    expect(logs).toContainEqual({
      event: "metering_failed",
      request_id: res.headers.get("X-Request-Id"),
      api_key_id: apiKey.id,
      error_name: "TypeError",
    });
    expect(JSON.stringify(logs)).not.toContain("3171014501900001");
  });
});
