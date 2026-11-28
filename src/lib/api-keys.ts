import { createHash, randomBytes } from "node:crypto";

/**
 * Format key: "idk_" + 32 byte acak (base64url, 43 karakter).
 * Karena entropinya tinggi (256 bit), SHA-256 tanpa salt cukup untuk penyimpanan dan
 * memungkinkan lookup langsung lewat indeks unik `key_hash`.
 */
export const API_KEY_PREFIX = "idk_";
const API_KEY_PATTERN = /^idk_[A-Za-z0-9_-]{43}$/;
/** Panjang awalan yang disimpan untuk identifikasi (mis. "idk_AbCd1234"). */
const DISPLAY_PREFIX_LENGTH = API_KEY_PREFIX.length + 8;

export interface GeneratedApiKey {
  /** Key mentah. Hanya ditampilkan SEKALI saat dibuat; tidak pernah disimpan. */
  key: string;
  hash: string;
  prefix: string;
}

export function generateApiKey(): GeneratedApiKey {
  const key = API_KEY_PREFIX + randomBytes(32).toString("base64url");
  return { key, hash: hashApiKey(key), prefix: key.slice(0, DISPLAY_PREFIX_LENGTH) };
}

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function isWellFormedApiKey(key: string): boolean {
  return API_KEY_PATTERN.test(key);
}

export interface ApiKeyRecord {
  id: string;
  rateLimitPerMinute: number;
  revoked: boolean;
}

export interface ApiKeyStore {
  findByHash(hash: string): Promise<ApiKeyRecord | null>;
}

export type StatusClass = "2xx" | "3xx" | "4xx" | "5xx";

export interface UsageEvent {
  apiKeyId: string;
  /** YYYY-MM-DD (UTC). */
  day: string;
  endpoint: string;
  statusClass: StatusClass;
}

export interface UsageStore {
  increment(event: UsageEvent): Promise<void>;
}
