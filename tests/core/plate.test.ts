import { describe, expect, it } from "vitest";
import { parsePlate, PLATE_DATA_VERSION } from "../../src/core/plate.js";
import plateData from "../../src/data/id-plate-regions.json" with { type: "json" };

describe("parsePlate — format valid", () => {
  it("mem-parse contoh openapi.yaml", () => {
    expect(parsePlate("B 1234 ABC")).toEqual({
      formatValid: true,
      reasons: [],
      regionCode: "B",
      regionName: "Jakarta, Kepulauan Seribu, Depok, Bekasi, Tangerang, Tangerang Selatan",
      province: "DKI Jakarta",
      number: "1234",
      suffix: "ABC",
      normalized: "B 1234 ABC",
    });
  });

  it.each(["B 1234 ABC", "B1234ABC", "b 1234 abc", "B-1234-ABC", "B.1234.ABC", "  B  1234   ABC  "])(
    "%j dinormalisasi ke 'B 1234 ABC'",
    (input) => {
      const r = parsePlate(input);
      expect(r.formatValid).toBe(true);
      expect(r.normalized).toBe("B 1234 ABC");
    },
  );

  it.each([
    ["AB 1 A", "AB", "1", "A", "DI Yogyakarta"],
    ["D 12 XY", "D", "12", "XY", "Jawa Barat"],
    ["L 999 ZZ", "L", "999", "ZZ", "Jawa Timur"],
    ["DK 9999 AAA", "DK", "9999", "AAA", "Bali"],
    ["PB 7 AB", "PB", "7", "AB", "Papua Barat"],
  ])("%s", (input, regionCode, number, suffix, province) => {
    expect(parsePlate(input)).toMatchObject({ formatValid: true, regionCode, number, suffix, province });
  });

  it("seri huruf boleh kosong (Perpol 7/2021, Lampiran C)", () => {
    expect(parsePlate("B 1234")).toMatchObject({ formatValid: true, suffix: "", normalized: "B 1234" });
  });

  it("kode dua huruf tidak tertukar dengan kode satu huruf (AD ≠ A + D...)", () => {
    expect(parsePlate("AD 1234 XY").regionCode).toBe("AD");
    expect(parsePlate("A 1234 XY").regionCode).toBe("A");
  });
});

describe("parsePlate — tidak valid", () => {
  it.each([
    ["kosong", ""],
    ["tanpa kode wilayah", "1234 ABC"],
    ["tanpa nomor", "B ABC"],
    ["nomor 5 digit", "B 12345 AB"],
    ["seri 4 huruf", "B 1234 ABCD"],
    ["kode wilayah 3 huruf", "ABC 1234 D"],
    ["karakter lain", "B 1234 AB!"],
    ["digit di seri", "B 1234 A1"],
    ["pemisah lain", "B/1234/ABC"],
  ])("%s → invalid_format", (_label, input) => {
    expect(parsePlate(input)).toEqual({
      formatValid: false,
      reasons: ["invalid_format"],
      regionCode: null,
      regionName: null,
      province: null,
      number: null,
      suffix: null,
      normalized: null,
    });
  });

  it.each(["X 1234 AB", "QQ 1 A", "BX 12 AB"])("%s → unknown_region_code", (input) => {
    const r = parsePlate(input);
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["unknown_region_code"]);
    expect(r.regionName).toBeNull();
    expect(r.province).toBeNull();
  });

  it.each(["B 0123 AB", "B 0 AB", "B 0000"])("%s → invalid_number (nol di depan / nol)", (input) => {
    expect(parsePlate(input).reasons).toEqual(["invalid_number"]);
  });

  it("beberapa kesalahan sekaligus", () => {
    expect(parsePlate("X 0123").reasons).toEqual(["unknown_region_code", "invalid_number"]);
  });
});

describe("parsePlate — NRKB khusus", () => {
  it.each([
    ["RI 1", "RI"],
    ["CD 12 01", "CD"],
    ["CC 12 3", "CC"],
    ["ch 12-1", "CH"],
  ])("%s → special_plate_unsupported", (input, code) => {
    const r = parsePlate(input);
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["special_plate_unsupported"]);
    expect(r.regionCode).toBe(code);
  });

  it("DC (Sulawesi Barat) bukan kode khusus", () => {
    expect(parsePlate("DC 1234 AB")).toMatchObject({ formatValid: true, province: "Sulawesi Barat" });
  });
});

describe("data kode wilayah plat", () => {
  it("berversi, bersumber, 57 kode dari lampiran Perpol 7/2021", () => {
    expect(PLATE_DATA_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(plateData.source.join(" ")).toMatch(/Nomor 7 Tahun 2021/);
    expect(Object.keys(plateData.regions)).toHaveLength(57);
  });

  it("semua kode 1-2 huruf kapital dan tidak bentrok dengan kode khusus", () => {
    for (const code of Object.keys(plateData.regions)) {
      expect(code).toMatch(/^[A-Z]{1,2}$/);
      expect(plateData.special_codes).not.toHaveProperty(code);
    }
  });
});
