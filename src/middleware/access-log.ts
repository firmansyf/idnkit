import type { MiddlewareHandler } from "hono";
import { endpointOf } from "../lib/endpoint.js";
import type { LogFn } from "../lib/logger.js";

export function accessLog(log: LogFn): MiddlewareHandler {
  return async (c, next) => {
    const start = performance.now();
    await next();
    const apiKeyId = c.get("apiKey")?.id;
    log({
      event: "request",
      request_id: c.get("requestId"),
      method: c.req.method,
      endpoint: endpointOf(c),
      status: c.res.status,
      latency_ms: Math.round((performance.now() - start) * 100) / 100,
      ...(apiKeyId === undefined ? {} : { api_key_id: apiKeyId }),
    });
  };
}
