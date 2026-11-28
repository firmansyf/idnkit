import { PrismaPg } from "@prisma/adapter-pg";
import type { ApiKeyRecord, ApiKeyStore, UsageEvent, UsageStore } from "../lib/api-keys.js";
import { PrismaClient } from "./generated/client.js";

export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

export function prismaApiKeyStore(prisma: PrismaClient): ApiKeyStore {
  return {
    async findByHash(hash: string): Promise<ApiKeyRecord | null> {
      const row = await prisma.apiKey.findUnique({
        where: { keyHash: hash },
        select: { id: true, rateLimitPerMinute: true, revokedAt: true },
      });
      return row === null
        ? null
        : { id: row.id, rateLimitPerMinute: row.rateLimitPerMinute, revoked: row.revokedAt !== null };
    },
  };
}

export function prismaUsageStore(prisma: PrismaClient): UsageStore {
  return {
    async increment({ apiKeyId, day, endpoint, statusClass }: UsageEvent): Promise<void> {
      // INSERT ... ON CONFLICT agar atomik di bawah request bersamaan (upsert Prisma bisa
      // jatuh ke SELECT+INSERT dan gagal dengan unique violation).
      await prisma.$executeRaw`
        INSERT INTO usage_daily (api_key_id, day, endpoint, status_class, requests)
        VALUES (${apiKeyId}::uuid, ${day}::date, ${endpoint}, ${statusClass}, 1)
        ON CONFLICT (api_key_id, day, endpoint, status_class)
        DO UPDATE SET requests = usage_daily.requests + 1`;
    },
  };
}
