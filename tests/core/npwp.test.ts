import { describe, expect, it } from "vitest";
import { validateNpwp, type NpwpValidateResult } from "../../src/core/npwp.js";

const REF = new Date("2026-11-26T00:00:00Z");
const v = (input: string): NpwpValidateResult => validateNpwp(input, { referenceDate: REF });

const INVALID = (reason: string) => ({
  formatValid: false,
  reasons: [reason],
  format: null,
  normalized: null,
  npwp16Type: null,
});

describe("validateNpwp — 15 digit (format lama)", () => {
  it("contoh openapi.yaml", () => {
    expect(v("01.234.567.8-901.000")).toEqual({
      formatValid: true,
      reasons: [],
      format: "legacy_15",
      normalized: "01.234.567.8-901.000",
      npwp16Type: null,
    });
  });

  it.each(["012345678901000", "01 234 567 8 901 000", "01-234-567-8-901-000", " 01.234.567.8-901.000 "])(
    "%j → dinormalisasi ke pola titik/strip",
    (input) => {
      expect(v(input)).toMatchObject({ formatValid: true, format: "legacy_15", normalized: "01.234.567.8-901.000" });
    },
  );

  it("tidak dikonversi ke 16 digit (orang pribadi penduduk → NIK, bukan '0' + 15)", () => {
    expect(v("01.234.567.8-901.000").npwp16Type).toBeNull();
  });
});

describe("validateNpwp — 16 digit", () => {
  it("diawali 0 → turunan NPWP 15 digit (badan/instansi/bukan penduduk)", () => {
    expect(v("0012345678901000")).toEqual({
      formatValid: true,
      reasons: [],
      format: "new_16",
      normalized: "0012345678901000",
      npwp16Type: "prefixed_legacy",
    });
  });

  it("16 digit dengan pemisah", () => {
    expect(v("0012 3456 7890 1000").normalized).toBe("0012345678901000");
  });

  it("NIK dengan struktur valid → nik", () => {
    expect(v("3171014501900001")).toEqual({
      formatValid: true,
      reasons: [],
      format: "new_16",
      normalized: "3171014501900001",
      npwp16Type: "nik",
    });
  });

  it("NIK dengan tahun lahir ambigu tetap format valid", () => {
    expect(v("3171011508100001").formatValid).toBe(true);
  });

  it.each([
    ["tanggal mustahil", "3171013102900001"],
    ["kode kabupaten 00", "3100011508900001"],
    ["nomor urut 0000", "3171011508900000"],
  ])("NIK tidak valid (%s) → invalid_nik", (_label, input) => {
    expect(v(input)).toEqual({
      formatValid: false,
      reasons: ["invalid_nik"],
      format: "new_16",
      normalized: input,
      npwp16Type: "nik",
    });
  });
});

describe("validateNpwp — tidak valid", () => {
  it.each([
    ["kosong", ""],
    ["huruf", "01.234.567.8-901.00A"],
    ["pemisah lain", "01/234/567/8/901/000"],
    ["diawali pemisah", ".012345678901000"],
    ["diakhiri pemisah", "012345678901000."],
    ["tanda plus", "+012345678901000"],
  ])("%s → invalid_characters", (_label, input) => {
    expect(v(input)).toEqual(INVALID("invalid_characters"));
  });

  it.each([
    ["14 digit", "01234567890100"],
    ["17 digit", "01234567890100012"],
    ["9 digit", "012345678"],
  ])("%s → invalid_length", (_label, input) => {
    expect(v(input)).toEqual(INVALID("invalid_length"));
  });

  it("22 digit (NITKU) → nitku_not_supported", () => {
    expect(v("0012345678901000000001")).toEqual(INVALID("nitku_not_supported"));
  });

  it.each(["00.000.000.0-000.000", "000000000000000", "0000000000000000"])(
    "%s (placeholder 'tidak punya NPWP') → placeholder_number",
    (input) => {
      expect(v(input)).toEqual(INVALID("placeholder_number"));
    },
  );
});
