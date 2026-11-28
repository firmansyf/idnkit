import type { Context } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/**
 * Problem Details (RFC 9457). `detail` TIDAK boleh berisi nilai input dari klien
 * (NIK, nomor HP, dsb.) — hanya nama field dan penjelasan umum.
 */
export interface ProblemBody {
  type: string;
  title: string;
  status: number;
  detail?: string;
  request_id: string;
}

export interface ProblemDefinition {
  type: string;
  title: string;
  status: ContentfulStatusCode;
}

export const PROBLEMS = {
  validationError: { type: "/problems/validation-error", title: "Request body failed validation", status: 400 },
  malformedJson: { type: "/problems/malformed-json", title: "Request body is not valid JSON", status: 400 },
  unauthorized: { type: "/problems/unauthorized", title: "Missing or invalid API key", status: 401 },
  notFound: { type: "/problems/not-found", title: "Resource not found", status: 404 },
  payloadTooLarge: { type: "/problems/payload-too-large", title: "Request body too large", status: 413 },
  unsupportedMediaType: {
    type: "/problems/unsupported-media-type",
    title: "Content-Type must be application/json",
    status: 415,
  },
  rateLimited: { type: "/problems/rate-limited", title: "Rate limit exceeded", status: 429 },
  internal: { type: "/problems/internal-error", title: "Internal server error", status: 500 },
} as const satisfies Record<string, ProblemDefinition>;

export const PROBLEM_CONTENT_TYPE = "application/problem+json";

export function problem(c: Context, def: ProblemDefinition, detail?: string): Response {
  const body: ProblemBody = {
    type: def.type,
    title: def.title,
    status: def.status,
    ...(detail === undefined ? {} : { detail }),
    request_id: requestIdOf(c),
  };
  return c.json(body, def.status, { "Content-Type": PROBLEM_CONTENT_TYPE });
}

function requestIdOf(c: Context): string {
  const id: unknown = c.get("requestId");
  return typeof id === "string" ? id : "unknown";
}
