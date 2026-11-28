import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { parseCorsOrigins } from "./lib/cors.js";
import { createPrismaClient, prismaApiKeyStore, prismaUsageStore } from "./db/prisma-stores.js";
import { createRedisRateLimiter } from "./db/redis.js";
import { stdoutLog } from "./lib/logger.js";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL is required");
  process.exit(1);
}

let corsOrigins: string[];
try {
  corsOrigins = parseCorsOrigins(process.env.CORS_ORIGINS);
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? "0.0.0.0";
const prisma = createPrismaClient(databaseUrl);

// REDIS_URL di-set → rate limit dibagi antar instance; tidak di-set → in-memory per instance.
const redis = process.env.REDIS_URL ? createRedisRateLimiter(process.env.REDIS_URL, stdoutLog) : undefined;

const app = createApp({
  apiKeys: prismaApiKeyStore(prisma),
  usage: prismaUsageStore(prisma),
  corsOrigins,
  ...(redis ? { rateLimiter: redis.limiter } : {}),
});

const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
  process.stdout.write(`idnkit-api listening on http://${info.address}:${String(info.port)}\n`);
  process.stdout.write(`rate limit: ${redis ? "redis (shared)" : "in-memory (per instance)"}\n`);
});

function shutdown() {
  server.close((err) => {
    void Promise.allSettled([prisma.$disconnect(), redis?.close()]).finally(() => {
      if (err) console.error(err);
      process.exit(err ? 1 : 0);
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
