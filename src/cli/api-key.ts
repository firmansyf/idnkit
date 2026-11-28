/**
 * Kelola API key.
 *   pnpm key create <nama> [--rate-limit <per-menit>]
 *   pnpm key list
 *   pnpm key revoke <id>
 * Key mentah hanya dicetak sekali saat `create`; database hanya menyimpan hash-nya.
 */
import { parseArgs } from "node:util";
import { createPrismaClient } from "../db/prisma-stores.js";
import { generateApiKey } from "../lib/api-keys.js";

const out = (line: string) => process.stdout.write(`${line}\n`);

async function main(): Promise<number> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { "rate-limit": { type: "string" } },
  });
  const [command, arg] = positionals;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required");
    return 1;
  }
  const prisma = createPrismaClient(databaseUrl);

  try {
    switch (command) {
      case "create": {
        if (!arg) return usage();
        const rateLimitPerMinute = values["rate-limit"] === undefined ? 60 : Number(values["rate-limit"]);
        if (!Number.isInteger(rateLimitPerMinute) || rateLimitPerMinute < 1) {
          console.error("--rate-limit must be a positive integer");
          return 1;
        }
        const { key, hash, prefix } = generateApiKey();
        const row = await prisma.apiKey.create({
          data: { name: arg, keyHash: hash, keyPrefix: prefix, rateLimitPerMinute },
        });
        out(`id:          ${row.id}`);
        out(`name:        ${row.name}`);
        out(`rate limit:  ${String(row.rateLimitPerMinute)}/min`);
        out(`api key:     ${key}`);
        out("");
        out("Simpan key ini sekarang. Key tidak bisa ditampilkan lagi.");
        return 0;
      }
      case "list": {
        const rows = await prisma.apiKey.findMany({ orderBy: { createdAt: "asc" } });
        for (const r of rows) {
          const status = r.revokedAt ? `revoked ${r.revokedAt.toISOString()}` : "active";
          out(`${r.id}  ${r.keyPrefix}…  ${String(r.rateLimitPerMinute)}/min  ${status}  ${r.name}`);
        }
        return 0;
      }
      case "revoke": {
        if (!arg) return usage();
        const { count } = await prisma.apiKey.updateMany({
          where: { id: arg, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        out(count === 1 ? `revoked ${arg}` : `no active key with id ${arg}`);
        return count === 1 ? 0 : 1;
      }
      default:
        return usage();
    }
  } finally {
    await prisma.$disconnect();
  }
}

function usage(): number {
  console.error("usage: key create <name> [--rate-limit <n>] | key list | key revoke <id>");
  return 2;
}

process.exitCode = await main();
