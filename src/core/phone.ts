/**
 * Normalisasi dan validasi FORMAT nomor telepon Indonesia ke E.164.
 *
 * Parsing sepenuhnya diserahkan ke libphonenumber-js (metadata "max", agar tipe nomor
 * mobile/fixed line bisa dibedakan). Modul ini hanya: menolak nomor non-Indonesia,
 * memetakan tipe, dan memberi `operatorHint`.
 *
 * `operatorHint` hanya PERKIRAAN dari alokasi prefix awal. Nomor bisa pindah operator (MNP),
 * jadi jangan dipakai sebagai fakta (mis. untuk routing SMS atau penagihan).
 */
import { parsePhoneNumberFromString, type PhoneNumberType } from "libphonenumber-js/max";
import prefixData from "../data/id-mobile-prefixes.json" with { type: "json" };

export type PhoneReason = "not_a_phone_number" | "not_indonesian" | "invalid_number" | "has_extension";

export type PhoneType = "mobile" | "fixed_line" | "unknown";

export interface PhoneNormalizeResult {
  formatValid: boolean;
  reasons: PhoneReason[];
  /** Mis. "+6281234567890". null jika format tidak valid. */
  e164: string | null;
  /** Format nasional, mis. "0812-3456-7890". null jika format tidak valid. */
  national: string | null;
  type: PhoneType | null;
  /** Perkiraan merek operator dari prefix; hanya untuk nomor mobile. TIDAK andal (MNP). */
  operatorHint: string | null;
}

export const OPERATOR_HINT_NOTE =
  "Estimated from the original prefix allocation. Numbers can be ported between operators (MNP), so this is not reliable.";

export const PHONE_DATA_VERSION: string = prefixData.version;

const PREFIXES: Readonly<Record<string, string | undefined>> = prefixData.prefixes;

export function normalizePhone(input: string): PhoneNormalizeResult {
  // extract: false — input harus berupa nomor saja, bukan teks yang mengandung nomor.
  const parsed = parsePhoneNumberFromString(input, { defaultCountry: "ID", extract: false });

  if (parsed === undefined) return invalid("not_a_phone_number");
  if (parsed.country !== "ID") return invalid("not_indonesian");
  if (!parsed.isValid()) return invalid("invalid_number");
  // Ekstensi dibuang oleh E.164; tolak daripada menghilangkannya diam-diam.
  if (parsed.ext !== undefined) return invalid("has_extension");

  const type = mapType(parsed.getType());
  return {
    formatValid: true,
    reasons: [],
    e164: parsed.number,
    national: parsed.formatNational(),
    type,
    operatorHint: type === "mobile" ? (PREFIXES[parsed.nationalNumber.slice(0, 3)] ?? null) : null,
  };
}

function mapType(type: PhoneNumberType | undefined): PhoneType {
  if (type === "MOBILE") return "mobile";
  if (type === "FIXED_LINE") return "fixed_line";
  // FIXED_LINE_OR_MOBILE, TOLL_FREE, UAN, VOIP, dsb.
  return "unknown";
}

function invalid(reason: PhoneReason): PhoneNormalizeResult {
  return { formatValid: false, reasons: [reason], e164: null, national: null, type: null, operatorHint: null };
}
