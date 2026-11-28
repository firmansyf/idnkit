import { z } from "@hono/zod-openapi";
import { PROBLEM_CONTENT_TYPE } from "../lib/errors.js";

export const Problem = z
  .object({
    type: z.string().openapi({ format: "uri-reference" }),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    request_id: z.string(),
  })
  .openapi("Problem", {
    example: {
      type: "/problems/validation-error",
      title: "Request body failed validation",
      status: 400,
      detail: "nik: Invalid input: expected string, received number",
      request_id: "3f1c2b8e-5d4a-4e7b-9a10-2c6d8e9f0a1b",
    },
  });

const RATE_LIMIT_HEADERS = {
  "X-RateLimit-Limit": { description: "Batas request per menit untuk API key ini", schema: { type: "integer" } },
  "X-RateLimit-Remaining": { description: "Sisa request di window saat ini", schema: { type: "integer" } },
} as const;

const REQUEST_ID_HEADER = {
  "X-Request-Id": { description: "ID request; sama dengan `request_id` di body error", schema: { type: "string" } },
} as const;

const problemResponse = (description: string, headers: Record<string, unknown> = {}) => ({
  description,
  headers: { ...REQUEST_ID_HEADER, ...headers },
  content: { [PROBLEM_CONTENT_TYPE]: { schema: Problem } },
});

/** Respons 200 JSON dengan header rate limit dan request-id. */
export const okResponse = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  headers: { ...REQUEST_ID_HEADER, ...RATE_LIMIT_HEADERS },
  content: { "application/json": { schema } },
});

/** Respons error yang berlaku untuk semua endpoint POST /v1 terautentikasi. */
export const COMMON_ERROR_RESPONSES = {
  400: problemResponse("Body tidak valid atau bukan JSON yang sah"),
  401: problemResponse("API key tidak ada atau tidak valid"),
  413: problemResponse("Body melebihi batas ukuran (10 KB)"),
  415: problemResponse("Content-Type bukan application/json"),
  429: problemResponse("Rate limit terlampaui", {
    ...RATE_LIMIT_HEADERS,
    "Retry-After": { description: "Detik sampai window berikutnya", schema: { type: "integer" } },
  }),
} as const;
