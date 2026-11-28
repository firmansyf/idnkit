import { OpenAPIHono } from "@hono/zod-openapi";
import { bodyLimit } from "hono/body-limit";
import { requestId, type RequestIdVariables } from "hono/request-id";
import type { ApiKeyStore, UsageStore } from "./lib/api-keys.js";
import { corsMiddleware } from "./lib/cors.js";
import { PROBLEMS, problem } from "./lib/errors.js";
import { stdoutLog, type LogFn } from "./lib/logger.js";
import { inMemoryRateLimiter, type RateLimiter } from "./lib/rate-limit.js";
import { accessLog } from "./middleware/access-log.js";
import { apiKeyAuth } from "./middleware/auth.js";
import { errorHandler, notFoundHandler, validationHook } from "./middleware/errors.js";
import { metering } from "./middleware/metering.js";
import { rateLimit } from "./middleware/rate-limit.js";
import { registerOpenApi } from "./openapi.js";
import { healthRoutes } from "./routes/health.js";
import { nikRoutes } from "./routes/nik.js";
import { npwpRoutes } from "./routes/npwp.js";
import { phoneRoutes } from "./routes/phone.js";
import { plateRoutes } from "./routes/plate.js";

export const MAX_BODY_BYTES = 10 * 1024;

export interface AppDeps {
  apiKeys: ApiKeyStore;
  usage: UsageStore;
  rateLimiter?: RateLimiter;
  /** Sumber waktu; diinjeksi agar test deterministik. */
  now?: () => Date;
  log?: LogFn;
  /** Origin yang diizinkan CORS (hasil `parseCorsOrigins`). Kosong → CORS tidak dipasang. */
  corsOrigins?: readonly string[];
}

export function createApp(deps: AppDeps) {
  const {
    apiKeys,
    usage,
    rateLimiter = inMemoryRateLimiter(),
    now = () => new Date(),
    log = stdoutLog,
    corsOrigins = [],
  } = deps;

  const app = new OpenAPIHono<{ Variables: RequestIdVariables }>({ defaultHook: validationHook });

  app.use(requestId());
  app.use(accessLog(log));
  // CORS SEBELUM auth: preflight OPTIONS dari browser tidak membawa API key.
  if (corsOrigins.length > 0) app.use("/v1/*", corsMiddleware(corsOrigins));

  // Publik. Didaftarkan SEBELUM middleware auth: handler ini mengembalikan respons
  // sehingga middleware /v1/* di bawah tidak dijalankan untuknya.
  app.route("/v1", healthRoutes());
  registerOpenApi(app); // /openapi.json dan /docs (di luar /v1)

  app.use(
    "/v1/*",
    bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => problem(c, PROBLEMS.payloadTooLarge) }),
    apiKeyAuth(apiKeys),
    metering(usage, now, log),
    rateLimit(rateLimiter, now),
  );

  app.route("/v1", nikRoutes({ now }));
  app.route("/v1", phoneRoutes());
  app.route("/v1", plateRoutes());
  app.route("/v1", npwpRoutes({ now }));

  app.notFound(notFoundHandler);
  app.onError(errorHandler(log));

  return app;
}

export type App = ReturnType<typeof createApp>;
