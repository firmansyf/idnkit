/**
 * Bangun src/data/id-regions.json dari wilayah.sql (cahyadsn/wilayah, MIT), yang memuat
 * Kode dan Data Wilayah Administrasi Pemerintahan sesuai Kepmendagri.
 *
 *   curl -fsSL -o /tmp/wilayah.sql https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql
 *   pnpm --filter @yusuf-dev/idnkit exec tsx scripts/build-regions.ts /tmp/wilayah.sql <versi-YYYY-MM-DD> "<nomor Kepmendagri>" <commit-upstream>
 *
 * Hanya tingkat provinsi, kabupaten/kota, dan kecamatan (6 digit pertama NIK). File SQL hanya
 * di-parse sebagai teks, tidak dieksekusi.
 */
import { readFileSync, writeFileSync } from "node:fs";

const [sqlPath, version, decree, upstreamCommit] = process.argv.slice(2);
if (!sqlPath || !version || !/^\d{4}-\d{2}-\d{2}$/.test(version) || !decree || !upstreamCommit) {
  console.error('usage: build-regions.ts <wilayah.sql> <YYYY-MM-DD> "<nomor Kepmendagri>" <commit-upstream>');
  process.exit(2);
}

const ROW = /\('([0-9.]+)','((?:[^'\\]|\\.|'')*)'\)/g;
const provinces: Record<string, string> = {};
const regencies: Record<string, string> = {};
const districts: Record<string, string> = {};

for (const [, code = "", rawName = ""] of readFileSync(sqlPath, "utf8").matchAll(ROW)) {
  const name = rawName.replace(/''/g, "'").replace(/\\(.)/g, "$1").trim();
  const key = code.replace(/\./g, "");
  if (!/^\d+$/.test(key) || name === "") throw new Error(`baris tidak dikenal: ${code}`);
  if (code.length === 2) provinces[key] = name;
  else if (code.length === 5) regencies[key] = name;
  else if (code.length === 8) districts[key] = name;
}

const counts = [Object.keys(provinces).length, Object.keys(regencies).length, Object.keys(districts).length];
if (counts.some((n) => n === 0)) throw new Error(`data kosong: ${counts.join("/")}`);

const data = {
  version,
  source: [
    `Keputusan Menteri Dalam Negeri ${decree} (kode dan data wilayah administrasi pemerintahan)`,
    `Diekstrak dari https://github.com/cahyadsn/wilayah db/wilayah.sql commit ${upstreamCommit} (lisensi MIT, (c) Cahya DSN)`,
  ],
  note:
    "Nama mengikuti data wilayah TERKINI. Kode wilayah NIK adalah tempat NIK pertama kali diterbitkan; " +
    "NIK lama dari wilayah yang sudah dimekarkan/diubah bisa memakai kode yang tidak lagi ada (nama → null).",
  counts: { provinces: counts[0], regencies: counts[1], districts: counts[2] },
  provinces,
  regencies,
  districts,
};

const out = new URL("../src/data/id-regions.json", import.meta.url);
writeFileSync(out, `${JSON.stringify(data)}\n`);
process.stdout.write(`ditulis: ${out.pathname} (${String(counts[0])} provinsi, ${String(counts[1])} kab/kota, ${String(counts[2])} kecamatan)\n`);
