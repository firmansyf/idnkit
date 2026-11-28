/**
 * Parsing dan validasi FORMAT Nomor Induk Kependudukan (NIK).
 *
 * Ini hanya memeriksa struktur. Hasil `formatValid: true` BUKAN bukti bahwa NIK terdaftar
 * di Dukcapil.
 *
 * Struktur (16 digit), dasar: PP No. 37 Tahun 2007 Pasal 37, dan penjelasan Dukcapil yang dikutip
 * media (mis. https://news.detik.com/berita/d-8191210/mengenal-struktur-nik-ktp-dan-arti-di-balik-16-digit-kodenya):
 *   PP KK CC  DD MM YY  SSSS
 *   - PP/KK/CC : kode provinsi / kabupaten-kota / kecamatan tempat NIK pertama kali diterbitkan
 *   - DD       : tanggal lahir; untuk perempuan ditambah 40 (41-71)
 *   - MM, YY   : bulan dan dua digit terakhir tahun lahir
 *   - SSSS     : nomor urut, dimulai dari 0001
 *
 * Nama wilayah diambil dari data Kepmendagri berversi (src/data/id-regions.json). Kode yang tidak
 * ada di data TIDAK membuat format tidak valid: kode NIK adalah tempat penerbitan pertama, dan
 * NIK lama dari wilayah yang sudah dimekarkan bisa memakai kode yang kini tidak ada (nama → null).
 * Struktur kode hanya dicek bukan "00".
 */
import regionData from "./data/id-regions.json" with { type: "json" };

const PROVINCES: Readonly<Record<string, string | undefined>> = regionData.provinces;
const REGENCIES: Readonly<Record<string, string | undefined>> = regionData.regencies;
const DISTRICTS: Readonly<Record<string, string | undefined>> = regionData.districts;

export const REGION_DATA_VERSION: string = regionData.version;

export type NikReason =
  | "invalid_characters"
  | "invalid_length"
  | "invalid_region_code"
  | "invalid_birth_date"
  | "invalid_serial";

export type Gender = "male" | "female";

export interface NikRegion {
  provinceCode: string;
  regencyCode: string;
  districtCode: string;
  /** Nama menurut data wilayah terkini; null jika kode tidak ada di data. */
  provinceName: string | null;
  regencyName: string | null;
  districtName: string | null;
}

export interface NikParseResult {
  formatValid: boolean;
  reasons: NikReason[];
  /** null jika input tidak berupa 16 digit sehingga struktur tidak bisa dibaca. */
  region: NikRegion | null;
  /** ISO date (YYYY-MM-DD). null jika tanggal tidak valid ATAU tahun ambigu. */
  birthDate: string | null;
  /** true jika YY dapat berarti 19YY maupun 20YY dan keduanya mungkin. */
  birthYearAmbiguous: boolean;
  /** Tahun lahir yang mungkin, urut naik. Kosong jika tanggal tidak valid. */
  birthYearCandidates: number[];
  gender: Gender | null;
  serial: string | null;
}

export interface ParseNikOptions {
  /**
   * Tanggal acuan untuk menyingkirkan kandidat tanggal lahir di masa depan.
   * Diteruskan secara eksplisit agar fungsi tetap murni dan dapat diuji. Dibandingkan memakai UTC.
   */
  referenceDate: Date;
}

const NIK_LENGTH = 16;
const FEMALE_DAY_OFFSET = 40;

export function parseNik(input: string, options: ParseNikOptions): NikParseResult {
  const nik = input.trim();
  const reasons: NikReason[] = [];

  if (!/^[0-9]*$/.test(nik)) reasons.push("invalid_characters");
  if (nik.length !== NIK_LENGTH) reasons.push("invalid_length");

  if (reasons.length > 0) {
    return {
      formatValid: false,
      reasons,
      region: null,
      birthDate: null,
      birthYearAmbiguous: false,
      birthYearCandidates: [],
      gender: null,
      serial: null,
    };
  }

  const region: NikRegion = {
    provinceCode: nik.slice(0, 2),
    regencyCode: nik.slice(2, 4),
    districtCode: nik.slice(4, 6),
    provinceName: PROVINCES[nik.slice(0, 2)] ?? null,
    regencyName: REGENCIES[nik.slice(0, 4)] ?? null,
    districtName: DISTRICTS[nik.slice(0, 6)] ?? null,
  };
  const rawDay = Number(nik.slice(6, 8));
  const month = Number(nik.slice(8, 10));
  const yy = Number(nik.slice(10, 12));
  const serial = nik.slice(12, 16);

  if (region.provinceCode === "00" || region.regencyCode === "00" || region.districtCode === "00") {
    reasons.push("invalid_region_code");
  }
  if (serial === "0000") reasons.push("invalid_serial");

  const decoded = decodeDay(rawDay);
  const candidates =
    decoded === null ? [] : birthYearCandidates(decoded.day, month, yy, options.referenceDate);

  if (candidates.length === 0) reasons.push("invalid_birth_date");

  const [onlyYear] = candidates;
  const birthDate =
    decoded !== null && candidates.length === 1 && onlyYear !== undefined
      ? toIsoDate(onlyYear, month, decoded.day)
      : null;

  return {
    formatValid: reasons.length === 0,
    reasons,
    region,
    birthDate,
    birthYearAmbiguous: candidates.length > 1,
    birthYearCandidates: candidates,
    gender: decoded?.gender ?? null,
    serial,
  };
}

function decodeDay(rawDay: number): { day: number; gender: Gender } | null {
  if (rawDay >= 1 && rawDay <= 31) return { day: rawDay, gender: "male" };
  if (rawDay >= 1 + FEMALE_DAY_OFFSET && rawDay <= 31 + FEMALE_DAY_OFFSET) {
    return { day: rawDay - FEMALE_DAY_OFFSET, gender: "female" };
  }
  return null;
}

/**
 * YY tidak menyimpan abad. Kandidat 19YY dan 20YY diperiksa: tanggal harus ada di kalender
 * (termasuk 29 Februari di tahun kabisat; 1900 bukan kabisat, 2000 kabisat) dan tidak boleh
 * melewati tanggal acuan.
 */
function birthYearCandidates(day: number, month: number, yy: number, reference: Date): number[] {
  return [1900 + yy, 2000 + yy].filter(
    (year) => isRealDate(year, month, day) && !isAfter(year, month, day, reference),
  );
}

function isRealDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12) return false;
  return day <= daysInMonth(year, month);
}

function daysInMonth(year: number, month: number): number {
  // Hari ke-0 bulan berikutnya = hari terakhir bulan ini.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isAfter(year: number, month: number, day: number, reference: Date): boolean {
  const ref = reference.getUTCFullYear() * 10_000 + (reference.getUTCMonth() + 1) * 100 + reference.getUTCDate();
  return year * 10_000 + month * 100 + day > ref;
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
