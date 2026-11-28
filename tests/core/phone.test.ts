import { describe, expect, it } from "vitest";
import { normalizePhone, PHONE_DATA_VERSION } from "../../src/core/phone.js";
import prefixData from "../../src/data/id-mobile-prefixes.json" with { type: "json" };

const VALID_MOBILE = {
  formatValid: true,
  reasons: [],
  e164: "+6281234567890",
  national: "0812-3456-7890",
  type: "mobile",
  operatorHint: "Telkomsel",
};

describe("normalizePhone — berbagai penulisan nomor yang sama", () => {
  it.each([
    "0812-3456-7890",
    "081234567890",
    "0812 3456 7890",
    "(0812) 3456-7890",
    "+62 812 3456 7890",
    "+6281234567890",
    "6281234567890",
    "+62 (0) 812 3456 7890",
    "81234567890",
    "  081234567890  ",
  ])("%j → +6281234567890", (input) => {
    expect(normalizePhone(input)).toEqual(VALID_MOBILE);
  });
});

describe("normalizePhone — tipe nomor", () => {
  it("telepon rumah → fixed_line, tanpa operator_hint", () => {
    expect(normalizePhone("(021) 5551234")).toEqual({
      formatValid: true,
      reasons: [],
      e164: "+62215551234",
      national: "(021) 5551234",
      type: "fixed_line",
      operatorHint: null,
    });
  });

  it.each(["+62 22 1234567", "0361 123456"])("%j → fixed_line", (input) => {
    expect(normalizePhone(input).type).toBe("fixed_line");
  });

  it("bebas pulsa (TOLL_FREE) → unknown", () => {
    const r = normalizePhone("0800-1-234567");
    expect(r.formatValid).toBe(true);
    expect(r.type).toBe("unknown");
    expect(r.operatorHint).toBeNull();
  });

  it("nomor pendek layanan (UAN) → unknown", () => {
    expect(normalizePhone("1500-123").type).toBe("unknown");
  });
});

describe("normalizePhone — operator_hint (perkiraan, bukan fakta)", () => {
  it.each([
    ["0811-1234-5678", "Telkomsel"],
    ["0852-1234-5678", "Telkomsel"],
    ["0814-1234-5678", "Indosat"],
    ["0857-1234-5678", "Indosat"],
    ["0895-1234-5678", "Tri"],
    ["0817-1234-5678", "XL"],
    ["0878-1234-5678", "XL"],
    ["0831-1234-5678", "Axis"],
    ["0881-1234-5678", "Smartfren"],
  ])("%s → %s", (input, hint) => {
    expect(normalizePhone(input).operatorHint).toBe(hint);
  });

  it("prefix mobile valid tapi tidak ada di data (0854) → null, bukan tebakan", () => {
    const r = normalizePhone("085412345678");
    expect(r.formatValid).toBe(true);
    expect(r.type).toBe("mobile");
    expect(r.operatorHint).toBeNull();
  });

  it("data prefix berversi dan bersumber", () => {
    expect(PHONE_DATA_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(prefixData.source.length).toBeGreaterThan(0);
    for (const key of Object.keys(prefixData.prefixes)) expect(key).toMatch(/^8\d{2}$/);
  });
});

describe("normalizePhone — tidak valid", () => {
  it.each([
    ["kosong", ""],
    ["hanya spasi", "   "],
    ["huruf", "0812ABC"],
    ["teks berisi nomor (tidak diekstrak)", "hubungi 081234567890"],
    ["hanya kode negara", "+628"],
  ])("%s → not_a_phone_number", (_label, input) => {
    expect(normalizePhone(input)).toEqual({
      formatValid: false,
      reasons: ["not_a_phone_number"],
      e164: null,
      national: null,
      type: null,
      operatorHint: null,
    });
  });

  it.each([
    ["Amerika Serikat", "+1 202 555 0143"],
    ["Malaysia", "+60 12-345 6789"],
    ["Singapura", "+65 8123 4567"],
  ])("%s → not_indonesian", (_label, input) => {
    expect(normalizePhone(input).reasons).toEqual(["not_indonesian"]);
  });

  it.each([
    ["terlalu pendek", "0812"],
    ["terlalu panjang", "08111234567890"],
    ["+62 terlalu panjang", "+62812345678901234"],
    ["awalan internasional 001", "001-803-1234"],
  ])("%s → invalid_number", (_label, input) => {
    const r = normalizePhone(input);
    expect(r.formatValid).toBe(false);
    expect(r.reasons).toEqual(["invalid_number"]);
    expect(r.e164).toBeNull();
  });

  it("ekstensi ditolak, tidak dibuang diam-diam", () => {
    expect(normalizePhone("0812 3456 7890 ext 12").reasons).toEqual(["has_extension"]);
  });
});
