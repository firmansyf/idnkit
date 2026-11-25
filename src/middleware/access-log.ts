import type { MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import type { LogFn } from "../lib/logger.js";

export function accessLog(log: LogFn): MiddlewareHandler {
  return async (c, next) => {
    const start = performance.now();
    await next();
    log({
      event: "request",
      request_id: c.get("requestId"),
      method: c.req.method,
      endpoint: routePath(c, -1),
      status: c.res.status,
      latency_ms: Math.round((performance.now() - start) * 100) / 100,
    });
  };
}
