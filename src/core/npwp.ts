/**
 * Validasi FORMAT Nomor Pokok Wajib Pajak (NPWP).
 *
 * Bukan verifikasi bahwa NPWP terdaftar atau aktif di DJP.
 *
 * Dasar:
 *   - PMK 112/PMK.03/2022 (diubah PMK 136/2023): NPWP 16 digit.
 *       * Orang pribadi penduduk: NIK berfungsi sebagai NPWP.
 *       * Orang pribadi bukan penduduk, badan, instansi pemerintah: angka "0" + NPWP 15 digit.
 *     https://peraturan.bpk.go.id/Details/217310/pmk-no-112
 *     https://jdih.kemenkeu.go.id/dok/pmk-136-tahun-2023/summary
 *   - PER-6/PJ/2024: sejak 1 Juli 2024 layanan memakai NPWP 16 digit / NITKU; NPWP 15 digit
 *     masih dipakai untuk layanan tertentu selama transisi, jadi format lama tetap diterima.
 *     https://www.pajak.go.id/sites/default/files/lampiran/PER06PJ2024.pdf
 *   - NITKU (identitas tempat kegiatan usaha) = NPWP 16 digit + 6 digit; bukan NPWP.
 *     https://www.pajak.go.id/index.php/system/files/2023-12/FAQ%20Terkait%20NITKU.pdf
 *
 * Sengaja TIDAK dilakukan:
 *   - Validasi check digit NPWP 15 digit: algoritmanya tidak dipublikasikan resmi oleh DJP.
 *   - Konversi 15 → 16 digit: untuk orang pribadi penduduk hasilnya NIK, bukan "0" + 15 digit,
 *     dan jenis wajib pajak tidak bisa dipastikan dari nomornya saja.
 */
import { parseNik } from "./nik.js";

export type NpwpReason =
  | "invalid_characters"
  | "invalid_length"
  | "nitku_not_supported"
  | "placeholder_number"
  | "invalid_nik";

export type NpwpFormat = "legacy_15" | "new_16";

/** Jenis NPWP 16 digit menurut PMK 112/2022: NIK, atau "0" + NPWP 15 digit. */
export type Npwp16Type = "nik" | "prefixed_legacy";

export interface NpwpValidateResult {
  formatValid: boolean;
  reasons: NpwpReason[];
  format: NpwpFormat | null;
  /** legacy_15: "01.234.567.8-901.000"; new_16: 16 digit tanpa pemisah. */
  normalized: string | null;
  npwp16Type: Npwp16Type | null;
}

export interface ValidateNpwpOptions {
  /** Diteruskan ke validasi NIK (untuk NPWP 16 digit berbentuk NIK). */
  referenceDate: Date;
}

const NITKU_LENGTH = 22;

export function validateNpwp(input: string, options: ValidateNpwpOptions): NpwpValidateResult {
  const raw = input.trim();
  // Pemisah lazim: titik, tanda hubung, spasi (mis. "01.234.567.8-901.000").
  if (!/^[0-9][0-9.\- ]*$/.test(raw) || /[.\- ]$/.test(raw)) return invalid("invalid_characters");

  const digits = raw.replace(/[.\- ]/g, "");
  if (/^0+$/.test(digits)) return invalid("placeholder_number");

  if (digits.length === 15) {
    return {
      formatValid: true,
      reasons: [],
      format: "legacy_15",
      normalized: formatLegacy(digits),
      npwp16Type: null,
    };
  }

  if (digits.length === 16) {
    // NIK tidak pernah diawali 0 (kode provinsi 11-9x), jadi awalan 0 = turunan NPWP 15 digit.
    if (digits.startsWith("0")) {
      return { formatValid: true, reasons: [], format: "new_16", normalized: digits, npwp16Type: "prefixed_legacy" };
    }
    const nikValid = parseNik(digits, { referenceDate: options.referenceDate }).formatValid;
    return {
      formatValid: nikValid,
      reasons: nikValid ? [] : ["invalid_nik"],
      format: "new_16",
      normalized: digits,
      npwp16Type: "nik",
    };
  }

  return invalid(digits.length === NITKU_LENGTH ? "nitku_not_supported" : "invalid_length");
}

function formatLegacy(d: string): string {
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}.${d.slice(8, 9)}-${d.slice(9, 12)}.${d.slice(12, 15)}`;
}

function invalid(reason: NpwpReason): NpwpValidateResult {
  return { formatValid: false, reasons: [reason], format: null, normalized: null, npwp16Type: null };
}
