import type { Context, ErrorHandler, MiddlewareHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { endpointOf } from "../lib/endpoint.js";
import type { ZodError } from "zod";
import { PROBLEMS, problem } from "../lib/errors.js";
import type { LogFn } from "../lib/logger.js";

const JSON_MEDIA_TYPE = /^application\/([\w.-]+\+)?json$/i;

/** Tolak body non-JSON dengan 415 (validator Hono diam-diam memperlakukannya sebagai `{}`). */
export const requireJson: MiddlewareHandler = async (c, next) => {
  const mediaType = (c.req.header("Content-Type") ?? "").split(";")[0]?.trim() ?? "";
  if (!JSON_MEDIA_TYPE.test(mediaType)) return problem(c, PROBLEMS.unsupportedMediaType);
  await next();
  return undefined;
};

/**
 * Hook validasi untuk @hono/zod-openapi. Detail hanya memuat path field dan pesan Zod
 * (pesan Zod tidak menyertakan nilai input).
 */
export function validationHook(
  result: { success: true } | { success: false; error: ZodError },
  c: Context,
): Response | undefined {
  if (result.success) return undefined;
  const detail = result.error.issues
    .map((issue) => `${issue.path.length > 0 ? issue.path.join(".") : "(body)"}: ${issue.message}`)
    .join("; ");
  return problem(c, PROBLEMS.validationError, detail);
}

export const notFoundHandler: NotFoundHandler = (c) => problem(c, PROBLEMS.notFound);

export function errorHandler(log: LogFn): ErrorHandler {
  return (err, c) => {
    if (err instanceof HTTPException) {
      // Dilempar validator Hono saat c.req.json() gagal.
      if (err.status === 400 && err.message.startsWith("Malformed JSON")) {
        return problem(c, PROBLEMS.malformedJson);
      }
      // Pesan HTTPException tidak diteruskan ke klien maupun log.
      return problem(c, { type: "about:blank", title: "HTTP error", status: err.status });
    }
    log({
      event: "unhandled_error",
      request_id: c.get("requestId"),
      endpoint: endpointOf(c),
      error_name: err.name,
    });
    return problem(c, PROBLEMS.internal);
  };
}
