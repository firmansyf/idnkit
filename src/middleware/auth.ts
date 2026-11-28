import type { MiddlewareHandler } from "hono";
import {
  hashApiKey,
  isWellFormedApiKey,
  type ApiKeyRecord,
  type ApiKeyStore,
} from "../lib/api-keys.js";
import { PROBLEMS, problem } from "../lib/errors.js";

declare module "hono" {
  interface ContextVariableMap {
    /** Diisi oleh middleware auth setelah API key terverifikasi. */
    apiKey: ApiKeyRecord | undefined;
  }
}

const BEARER = /^Bearer[ \t]+(\S+)[ \t]*$/i;

/**
 * Auth: `Authorization: Bearer <api_key>`. Key di-hash lalu dicari lewat hash; key mentah
 * tidak disimpan, tidak di-log, dan tidak dipantulkan di respons.
 */
export function apiKeyAuth(store: ApiKeyStore): MiddlewareHandler {
  return async (c, next) => {
    const token = BEARER.exec(c.req.header("Authorization") ?? "")?.[1];

    if (token === undefined) {
      return unauthorized(c, "Send an API key in the Authorization header: Bearer <api_key>");
    }
    // Tolak key yang bentuknya salah tanpa query DB.
    const record = isWellFormedApiKey(token) ? await store.findByHash(hashApiKey(token)) : null;
    if (record === null || record.revoked) {
      return unauthorized(c, "The API key is invalid or has been revoked");
    }

    c.set("apiKey", record);
    await next();
    return undefined;
  };
}

function unauthorized(c: Parameters<MiddlewareHandler>[0], detail: string): Response {
  c.header("WWW-Authenticate", 'Bearer realm="idnkit"');
  return problem(c, PROBLEMS.unauthorized, detail);
}
