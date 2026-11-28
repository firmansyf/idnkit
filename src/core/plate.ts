/**
 * Parsing dan validasi FORMAT Nomor Registrasi Kendaraan Bermotor (NRKB / plat nomor).
 *
 * Bukan verifikasi bahwa kendaraan terdaftar. Hanya struktur dan kode wilayah.
 *
 * Dasar: Peraturan Kepolisian No. 7 Tahun 2021 tentang Registrasi dan Identifikasi
 * Kendaraan Bermotor, Lampiran:
 *   - NRKB ditulis berurutan: kode wilayah, nomor urut registrasi, seri huruf.
 *   - Kode wilayah: tabel huruf A (1-2 huruf, mis. B, AB) → src/data/id-plate-regions.json.
 *   - Nomor urut registrasi: 1 s.d. 9999 (huruf C angka 1).
 *   - Seri huruf: A-Z, lalu 2 huruf (AA..ZZ), lalu 3 huruf (AAA..) (huruf C angka 3).
 *     Seri boleh kosong (contoh lampiran: "Kode Wil.-1 s.d. 1999").
 *
 * NRKB khusus (RI, CD/CC/CH diplomatik/konsuler, TNKB-LBN kendaraan asing) punya susunan
 * berbeda (mis. kode negara) dan belum didukung: dikembalikan sebagai
 * `special_plate_unsupported`, bukan dianggap salah format.
 */
import plateData from "../data/id-plate-regions.json" with { type: "json" };

export type PlateReason =
  | "invalid_format"
  | "special_plate_unsupported"
  | "unknown_region_code"
  | "invalid_number";

export interface PlateParseResult {
  formatValid: boolean;
  reasons: PlateReason[];
  /** Kode wilayah, mis. "B". null jika struktur tidak terbaca. */
  regionCode: string | null;
  /** Ringkasan lingkup wilayah registrasi dari lampiran Perpol, mis. "Bandung, Cimahi, Bandung Barat". */
  regionName: string | null;
  province: string | null;
  /** Nomor urut registrasi tanpa nol di depan, mis. "1234". */
  number: string | null;
  /** Seri huruf, mis. "ABC"; string kosong jika tidak ada. */
  suffix: string | null;
  /** Penulisan baku, mis. "B 1234 ABC". */
  normalized: string | null;
}

export const PLATE_DATA_VERSION: string = plateData.version;

const REGIONS: Readonly<Record<string, { province: string; area: string } | undefined>> = plateData.regions;
const SPECIAL_CODES: Readonly<Record<string, string | undefined>> = plateData.special_codes;

// Pemisah yang diterima antar bagian: spasi, tanda hubung, titik.
const PLATE_PATTERN = /^([A-Z]{1,2})[\s.-]*([0-9]{1,4})[\s.-]*([A-Z]{0,3})$/;
const SPECIAL_PREFIX = /^([A-Z]{2})[\s.-]*[0-9]/;

export function parsePlate(input: string): PlateParseResult {
  const plate = input.trim().toUpperCase();

  const special = SPECIAL_PREFIX.exec(plate)?.[1];
  if (special !== undefined && SPECIAL_CODES[special] !== undefined) {
    return { ...EMPTY, reasons: ["special_plate_unsupported"], regionCode: special };
  }

  const match = PLATE_PATTERN.exec(plate);
  if (match === null) return { ...EMPTY, reasons: ["invalid_format"] };

  const [, regionCode = "", number = "", suffix = ""] = match;
  const reasons: PlateReason[] = [];

  const region = REGIONS[regionCode];
  if (region === undefined) reasons.push("unknown_region_code");
  // Nomor urut dimulai dari 1; nol di depan bukan penulisan yang sah.
  if (number.startsWith("0")) reasons.push("invalid_number");

  return {
    formatValid: reasons.length === 0,
    reasons,
    regionCode,
    regionName: region?.area ?? null,
    province: region?.province ?? null,
    number,
    suffix,
    normalized: [regionCode, number, suffix].filter((part) => part !== "").join(" "),
  };
}

const EMPTY: PlateParseResult = {
  formatValid: false,
  reasons: [],
  regionCode: null,
  regionName: null,
  province: null,
  number: null,
  suffix: null,
  normalized: null,
};
