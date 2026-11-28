import { describe, expect, it } from "vitest";
import { parseNik, REGION_DATA_VERSION, type NikParseResult } from "../src/nik.js";
import regionData from "../src/data/id-regions.json" with { type: "json" };

// Tanggal acuan tetap agar hasil deterministik.
const REF = new Date("2026-11-26T00:00:00Z");
const parse = (nik: string, referenceDate: Date = REF): NikParseResult => parseNik(nik, { referenceDate });

/** Susun NIK dari bagian-bagiannya: wilayah (6) + DDMMYY (6) + urut (4). */
const nik = (ddmmyy: string, region = "317101", serial = "0001") => `${region}${ddmmyy}${serial}`;

describe("parseNik — struktur valid", () => {
  it("mem-parse NIK laki-laki dengan tahun tidak ambigu", () => {
    expect(parse(nik("150890"))).toEqual({
      formatValid: true,
      reasons: [],
      region: {
        provinceCode: "31",
        regencyCode: "71",
        districtCode: "01",
        provinceName: "Daerah Khusus Ibukota Jakarta",
        regencyName: "Kota Administrasi Jakarta Pusat",
        districtName: "Gambir",
      },
      birthDate: "1990-08-15",
      birthYearAmbiguous: false,
      birthYearCandidates: [1990],
      gender: "male",
      serial: "0001",
    });
  });

  it("mem-parse contoh di openapi.yaml (perempuan, DD=45)", () => {
    const r = parse("3171014501900001");
    expect(r.formatValid).toBe(true);
    expect(r.gender).toBe("female");
    expect(r.birthDate).toBe("1990-01-05");
  });

  it("memangkas spasi di awal/akhir", () => {
    expect(parse(`  ${nik("150890")}\n`).formatValid).toBe(true);
  });
});

describe("parseNik — hari 41-71 (perempuan)", () => {
  it.each([
    ["41", 1],
    ["50", 10],
    ["71", 31],
  ])("DD=%s → perempuan, hari %i", (dd, day) => {
    const r = parse(nik(`${dd}0190`));
    expect(r.formatValid).toBe(true);
    expect(r.gender).toBe("female");
    expect(r.birthDate).toBe(`1990-01-${String(day).padStart(2, "0")}`);
  });

  it.each(["01", "31"])("DD=%s → laki-laki", (dd) => {
    const r = parse(nik(`${dd}0190`));
    expect(r.formatValid).toBe(true);
    expect(r.gender).toBe("male");
  });

  it.each(["00", "32", "40", "72", "99"])("DD=%s di luar rentang → invalid_birth_date, gender null", (dd) => {
    const r = parse(nik(`${dd}0190`));
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["invalid_birth_date"]);
    expect(r.gender).toBeNull();
    expect(r.birthDate).toBeNull();
    expect(r.birthYearCandidates).toEqual([]);
  });

  it("perempuan 31+40 di bulan 30 hari → tidak valid", () => {
    expect(parse(nik("710490")).reasons).toEqual(["invalid_birth_date"]);
  });
});

describe("parseNik — tanggal mustahil", () => {
  it.each([
    ["bulan 00", "150090"],
    ["bulan 13", "151390"],
    ["31 April", "310490"],
    ["31 Juni", "310690"],
    ["30 Februari", "300290"],
    ["29 Februari non-kabisat (1990 & 2090)", "290290"],
  ])("%s", (_label, ddmmyy) => {
    const r = parse(nik(ddmmyy));
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["invalid_birth_date"]);
    expect(r.birthDate).toBeNull();
  });

  it("tanggal mustahil tetap mengembalikan wilayah, gender, dan nomor urut", () => {
    const r = parse(nik("710490", "327301", "0042"));
    expect(r.region).toMatchObject({ provinceCode: "32", regencyCode: "73", districtCode: "01" });
    expect(r.gender).toBe("female");
    expect(r.serial).toBe("0042");
  });
});

describe("parseNik — 29 Februari & tahun kabisat", () => {
  it("29 Feb YY=96 → 1996 kabisat, 2096 masa depan", () => {
    const r = parse(nik("290296"));
    expect(r.formatValid).toBe(true);
    expect(r.birthDate).toBe("1996-02-29");
    expect(r.birthYearCandidates).toEqual([1996]);
  });

  it("29 Feb perempuan (DD=69)", () => {
    const r = parse(nik("690296"));
    expect(r.gender).toBe("female");
    expect(r.birthDate).toBe("1996-02-29");
  });

  it("29 Feb YY=00 → 1900 bukan kabisat, hanya 2000", () => {
    const r = parse(nik("290200"));
    expect(r.formatValid).toBe(true);
    expect(r.birthYearAmbiguous).toBe(false);
    expect(r.birthYearCandidates).toEqual([2000]);
    expect(r.birthDate).toBe("2000-02-29");
  });

  it("29 Feb YY=04 → 1904 & 2004 sama-sama kabisat → ambigu", () => {
    const r = parse(nik("290204"));
    expect(r.formatValid).toBe(true);
    expect(r.birthYearAmbiguous).toBe(true);
    expect(r.birthYearCandidates).toEqual([1904, 2004]);
    expect(r.birthDate).toBeNull();
  });

  it("29 Feb YY=01 → 1901 & 2001 bukan kabisat → tidak valid", () => {
    expect(parse(nik("290201")).reasons).toEqual(["invalid_birth_date"]);
  });

  it("28 Feb YY=01 valid", () => {
    expect(parse(nik("280201")).formatValid).toBe(true);
  });
});

describe("parseNik — pivot abad (YY ambigu)", () => {
  it("YY=10 → 1910 dan 2010 mungkin → ambigu, tidak menebak", () => {
    const r = parse(nik("150810"));
    expect(r.formatValid).toBe(true);
    expect(r.birthYearAmbiguous).toBe(true);
    expect(r.birthYearCandidates).toEqual([1910, 2010]);
    expect(r.birthDate).toBeNull();
  });

  it("YY=90 → 2090 di masa depan → hanya 1990", () => {
    const r = parse(nik("150890"));
    expect(r.birthYearAmbiguous).toBe(false);
    expect(r.birthYearCandidates).toEqual([1990]);
  });

  it("tahun sama dengan acuan: tanggal hari ini masih ambigu", () => {
    const r = parse(nik("261126"));
    expect(r.birthYearCandidates).toEqual([1926, 2026]);
  });

  it("tahun sama dengan acuan: besok → hanya 19YY", () => {
    const r = parse(nik("271126"));
    expect(r.birthYearCandidates).toEqual([1926]);
    expect(r.birthDate).toBe("1926-11-27");
  });

  it("tahun sama dengan acuan: bulan depan → hanya 19YY", () => {
    expect(parse(nik("011226")).birthYearCandidates).toEqual([1926]);
  });

  it("tahun sama dengan acuan: bulan lalu → ambigu", () => {
    expect(parse(nik("311026")).birthYearCandidates).toEqual([1926, 2026]);
  });

  it("memakai komponen UTC dari tanggal acuan", () => {
    // 2026-11-26T23:30 di UTC+7 = 2026-11-26T16:30Z → acuan tetap 26 Nov.
    const ref = new Date("2026-11-26T16:30:00Z");
    expect(parse(nik("271126"), ref).birthYearCandidates).toEqual([1926]);
  });

  it("tanggal acuan berbeda mengubah hasil", () => {
    expect(parse(nik("150830"), new Date("2031-01-01T00:00:00Z")).birthYearCandidates).toEqual([1930, 2030]);
    expect(parse(nik("150830")).birthYearCandidates).toEqual([1930]);
  });
});

describe("parseNik — panjang salah", () => {
  it.each([
    ["kosong", ""],
    ["hanya spasi", "   "],
    ["15 digit", "317101150890000"],
    ["17 digit", "31710115089000011"],
  ])("%s → invalid_length", (_label, input) => {
    const r = parse(input);
    expect(r).toEqual({
      formatValid: false,
      reasons: ["invalid_length"],
      region: null,
      birthDate: null,
      birthYearAmbiguous: false,
      birthYearCandidates: [],
      gender: null,
      serial: null,
    });
  });
});

describe("parseNik — non-digit", () => {
  it.each([
    ["huruf", "31710115089000A1"],
    ["spasi di tengah", "3171 0115 0890 001"],
    ["tanda hubung", "317101-150890-001"],
    ["titik", "317101.1508900001"],
    ["tanda minus", "-317101150890001"],
    ["digit full-width", "３１７１０１１５０８９００００１"],
    ["digit Arab-Indic", "٣١٧١٠١١٥٠٨٩٠٠٠٠١"],
  ])("%s → invalid_characters, tidak di-parse", (_label, input) => {
    const r = parse(input);
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toContain("invalid_characters");
    expect(r.region).toBeNull();
    expect(r.serial).toBeNull();
  });

  it("non-digit dan panjang salah dilaporkan bersamaan", () => {
    expect(parse("abc").reasons).toEqual(["invalid_characters", "invalid_length"]);
  });

  it("non-digit dengan panjang 16 hanya invalid_characters", () => {
    expect(parse("31710115089000A1").reasons).toEqual(["invalid_characters"]);
  });
});

describe("parseNik — kode wilayah & nomor urut", () => {
  it.each([
    ["provinsi 00", "007101"],
    ["kabupaten/kota 00", "310001"],
    ["kecamatan 00", "317100"],
  ])("%s → invalid_region_code", (_label, region) => {
    const r = parse(nik("150890", region));
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["invalid_region_code"]);
    expect(r.birthDate).toBe("1990-08-15");
  });

  it("nomor urut 0000 → invalid_serial", () => {
    const r = parse(nik("150890", "317101", "0000"));
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["invalid_serial"]);
    expect(r.serial).toBe("0000");
  });

  it("nomor urut 9999 valid", () => {
    expect(parse(nik("150890", "317101", "9999")).formatValid).toBe(true);
  });

  it("beberapa kesalahan struktur dilaporkan sekaligus, berurutan", () => {
    expect(parse("0000003202900000").reasons).toEqual([
      "invalid_region_code",
      "invalid_serial",
      "invalid_birth_date",
    ]);
  });
});

describe("parseNik — nama wilayah (Kepmendagri)", () => {
  it("kode lengkap dikenal → nama provinsi, kab/kota, kecamatan", () => {
    expect(parse(nik("150890", "327301")).region).toEqual({
      provinceCode: "32",
      regencyCode: "73",
      districtCode: "01",
      provinceName: "Jawa Barat",
      regencyName: "Kota Bandung",
      districtName: "Sukasari",
    });
  });

  it("kecamatan tidak dikenal → hanya nama kecamatan null, format tetap valid", () => {
    const r = parse(nik("150890", "327399"));
    expect(r.formatValid).toBe(true);
    expect(r.region).toMatchObject({ provinceName: "Jawa Barat", regencyName: "Kota Bandung", districtName: null });
  });

  it("kode lama sebelum pemekaran (Merauke 91.01 → kini 93.01) tetap format valid, nama kab null", () => {
    const r = parse(nik("150890", "910101"));
    expect(r.formatValid).toBe(true);
    expect(r.reasons).toEqual([]);
    expect(r.region).toMatchObject({ provinceName: "Papua", regencyName: null, districtName: null });
    expect(parse(nik("150890", "930101")).region?.regencyName).toBe("Kabupaten Merauke");
  });

  it("provinsi tidak dikenal → semua nama null, format tetap valid", () => {
    const r = parse(nik("150890", "991101"));
    expect(r.formatValid).toBe(true);
    expect(r.region).toMatchObject({ provinceName: null, regencyName: null, districtName: null });
  });

  it("kode 00 tetap invalid_region_code dan tanpa nama", () => {
    const r = parse(nik("150890", "320001"));
    expect(r.reasons).toEqual(["invalid_region_code"]);
    expect(r.region).toMatchObject({ provinceName: "Jawa Barat", regencyName: null });
  });

  it("data berversi, bersumber, dan jumlahnya sesuai Kepmendagri 2025", () => {
    expect(REGION_DATA_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(regionData.source.join(" ")).toMatch(/300\.2\.2-2430 Tahun 2025/);
    expect(regionData.counts).toEqual({ provinces: 38, regencies: 514, districts: 7285 });
    expect(Object.keys(regionData.provinces)).toHaveLength(38);
    expect(Object.keys(regionData.regencies)).toHaveLength(514);
    expect(Object.keys(regionData.districts)).toHaveLength(7285);
  });

  it("semua kode berformat benar dan berhierarki (kecamatan → kab/kota → provinsi)", () => {
    for (const code of Object.keys(regionData.provinces)) expect(code).toMatch(/^\d{2}$/);
    for (const code of Object.keys(regionData.regencies)) {
      expect(code).toMatch(/^\d{4}$/);
      expect(regionData.provinces, code).toHaveProperty(code.slice(0, 2));
    }
    for (const code of Object.keys(regionData.districts)) {
      expect(code).toMatch(/^\d{6}$/);
      expect(regionData.regencies, code).toHaveProperty(code.slice(0, 4));
    }
  });
});
