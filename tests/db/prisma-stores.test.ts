import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createPrismaClient, prismaApiKeyStore, prismaUsageStore } from "../../src/db/prisma-stores.js";
import { generateApiKey } from "../../src/lib/api-keys.js";

const url = process.env.TEST_DATABASE_URL;

// Butuh Postgres: `pnpm db:up` (lokal) atau service postgres (CI).
describe.skipIf(!url)("Prisma stores (integrasi)", () => {
  const prisma = createPrismaClient(url ?? "");
  const apiKeys = prismaApiKeyStore(prisma);
  const usage = prismaUsageStore(prisma);

  beforeEach(async () => {
    await prisma.$executeRaw`TRUNCATE api_keys, usage_daily`;
  });
  afterAll(async () => {
    await prisma.$disconnect();
  });

  async function createKey(opts: { revoked?: boolean; rateLimitPerMinute?: number } = {}) {
    const generated = generateApiKey();
    const row = await prisma.apiKey.create({
      data: {
        name: "test",
        keyHash: generated.hash,
        keyPrefix: generated.prefix,
        ...(opts.rateLimitPerMinute === undefined ? {} : { rateLimitPerMinute: opts.rateLimitPerMinute }),
        ...(opts.revoked ? { revokedAt: new Date() } : {}),
      },
    });
    return { ...generated, id: row.id };
  }

  it("findByHash: key aktif", async () => {
    const k = await createKey({ rateLimitPerMinute: 120 });
    expect(await apiKeys.findByHash(k.hash)).toEqual({ id: k.id, rateLimitPerMinute: 120, revoked: false });
  });

  it("findByHash: key dicabut", async () => {
    const k = await createKey({ revoked: true });
    expect((await apiKeys.findByHash(k.hash))?.revoked).toBe(true);
  });

  it("findByHash: tidak ada → null", async () => {
    expect(await apiKeys.findByHash(generateApiKey().hash)).toBeNull();
  });

  it("key mentah tidak tersimpan di database", async () => {
    const k = await createKey();
    const rows = await prisma.$queryRaw<Record<string, unknown>[]>`SELECT * FROM api_keys`;
    expect(JSON.stringify(rows)).not.toContain(k.key);
  });

  it("increment atomik di bawah request bersamaan", async () => {
    const k = await createKey();
    const event = { apiKeyId: k.id, day: "2026-11-26", endpoint: "/v1/nik/parse", statusClass: "2xx" as const };
    await Promise.all(Array.from({ length: 25 }, () => usage.increment(event)));
    await usage.increment({ ...event, statusClass: "4xx" });
    await usage.increment({ ...event, day: "2026-11-27" });

    const rows = await prisma.usageDaily.findMany({ orderBy: [{ day: "asc" }, { statusClass: "asc" }] });
    expect(rows.map((r) => [r.day.toISOString().slice(0, 10), r.statusClass, r.requests])).toEqual([
      ["2026-11-26", "2xx", 25],
      ["2026-11-26", "4xx", 1],
      ["2026-11-27", "2xx", 1],
    ]);
  });

  it("hapus key menghapus pemakaiannya (cascade)", async () => {
    const k = await createKey();
    await usage.increment({ apiKeyId: k.id, day: "2026-11-26", endpoint: "/v1/nik/parse", statusClass: "2xx" });
    await prisma.apiKey.delete({ where: { id: k.id } });
    expect(await prisma.usageDaily.count()).toBe(0);
  });
});
