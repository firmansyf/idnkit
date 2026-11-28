/**
 * idnkit — validasi dan parsing FORMAT data Indonesia (NIK, nomor HP, plat nomor, NPWP).
 *
 * Hanya struktur/format. Bukan verifikasi identitas; tidak terhubung ke Dukcapil, DJP, atau Polri.
 */
export { parseNik, REGION_DATA_VERSION } from "./nik.js";
export type { Gender, NikParseResult, NikReason, NikRegion, ParseNikOptions } from "./nik.js";

export { normalizePhone, OPERATOR_HINT_NOTE, PHONE_DATA_VERSION } from "./phone.js";
export type { PhoneNormalizeResult, PhoneReason, PhoneType } from "./phone.js";

export { parsePlate, PLATE_DATA_VERSION } from "./plate.js";
export type { PlateParseResult, PlateReason } from "./plate.js";

export { validateNpwp } from "./npwp.js";
export type { Npwp16Type, NpwpFormat, NpwpReason, NpwpValidateResult, ValidateNpwpOptions } from "./npwp.js";
