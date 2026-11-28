import { z } from "@hono/zod-openapi";
import { PROBLEM_CONTENT_TYPE } from "../lib/errors.js";

export const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    request_id: z.string(),
  })
  .openapi("Problem");

const problemResponse = (description: string) => ({
  description,
  content: { [PROBLEM_CONTENT_TYPE]: { schema: Problem } },
});

/** Respons error yang berlaku untuk semua endpoint POST /v1 terautentikasi. */
export const COMMON_ERROR_RESPONSES = {
  400: problemResponse("Body tidak valid"),
  401: problemResponse("API key tidak ada atau tidak valid"),
  413: problemResponse("Body melebihi batas ukuran"),
  415: problemResponse("Content-Type bukan application/json"),
  429: problemResponse("Rate limit terlampaui"),
} as const;
