// Smoke test paket hasil `npm pack`, dijalankan dari proyek konsumen kosong:
//   npm install ./yusuf-dev-idnkit-x.y.z.tgz && node smoke.mjs
// Memastikan ESM + data JSON (import attributes) berfungsi di versi Node yang didukung.
import assert from "node:assert/strict";
import {
  normalizePhone,
  parseNik,
  parsePlate,
  validateNpwp,
  OPERATOR_HINT_NOTE,
  PHONE_DATA_VERSION,
  PLATE_DATA_VERSION,
  REGION_DATA_VERSION,
} from "@yusuf-dev/idnkit";

const referenceDate = new Date("2026-11-26T00:00:00Z");

const nik = parseNik("3171014501900001", { referenceDate });
assert.equal(nik.formatValid, true);
assert.equal(nik.birthDate, "1990-01-05");
assert.equal(nik.region?.districtName, "Gambir");

const phone = normalizePhone("0812-3456-7890");
assert.equal(phone.e164, "+6281234567890");
assert.equal(phone.operatorHint, "Telkomsel");
assert.ok(OPERATOR_HINT_NOTE.includes("MNP"));

assert.equal(parsePlate("b1234abc").normalized, "B 1234 ABC");
assert.equal(validateNpwp("01.234.567.8-901.000", { referenceDate }).format, "legacy_15");

for (const v of [PHONE_DATA_VERSION, PLATE_DATA_VERSION, REGION_DATA_VERSION]) assert.match(v, /^\d{4}-\d{2}-\d{2}$/);

process.stdout.write(`idnkit smoke OK on Node ${process.version}\n`);
