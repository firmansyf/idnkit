import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { parseCorsOrigins } from "./lib/cors.js";
import { createPrismaClient, prismaApiKeyStore, prismaUsageStore } from "./db/prisma-stores.js";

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

const app = createApp({ apiKeys: prismaApiKeyStore(prisma), usage: prismaUsageStore(prisma), corsOrigins });

const server = serve({ fetch: app.fetch, port, hostname }, (info) => {
  process.stdout.write(`idnkit-api listening on http://${info.address}:${String(info.port)}\n`);
});

function shutdown() {
  server.close((err) => {
    void prisma.$disconnect().finally(() => {
      if (err) console.error(err);
      process.exit(err ? 1 : 0);
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
