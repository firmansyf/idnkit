import type { MiddlewareHandler } from "hono";
import { PROBLEMS, problem } from "../lib/errors.js";
import type { RateLimiter } from "../lib/rate-limit.js";

/** Harus dipasang SETELAH `apiKeyAuth` (butuh `c.get("apiKey")`). */
export function rateLimit(limiter: RateLimiter, now: () => Date): MiddlewareHandler {
  return async (c, next) => {
    const apiKey = c.get("apiKey");
    if (apiKey === undefined) throw new Error("rateLimit middleware requires apiKeyAuth");

    const decision = await limiter.hit(apiKey.id, apiKey.rateLimitPerMinute, now().getTime());
    c.header("X-RateLimit-Limit", String(decision.limit));
    c.header("X-RateLimit-Remaining", String(decision.remaining));

    if (!decision.allowed) {
      c.header("Retry-After", String(decision.retryAfterSeconds));
      return problem(c, PROBLEMS.rateLimited, `Limit is ${String(decision.limit)} requests per minute`);
    }
    await next();
    return undefined;
  };
}
