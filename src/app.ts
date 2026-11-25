import { OpenAPIHono } from "@hono/zod-openapi";
import { bodyLimit } from "hono/body-limit";
import { requestId, type RequestIdVariables } from "hono/request-id";
import { PROBLEMS, problem } from "./lib/errors.js";
import { stdoutLog, type LogFn } from "./lib/logger.js";
import { accessLog } from "./middleware/access-log.js";
import { errorHandler, notFoundHandler, validationHook } from "./middleware/errors.js";
import { nikRoutes } from "./routes/nik.js";

export const MAX_BODY_BYTES = 10 * 1024;

export interface AppDeps {
  /** Sumber waktu; diinjeksi agar test deterministik. */
  now: () => Date;
  log: LogFn;
}

export function createApp(deps: Partial<AppDeps> = {}) {
  const { now = () => new Date(), log = stdoutLog } = deps;

  const app = new OpenAPIHono<{ Variables: RequestIdVariables }>({ defaultHook: validationHook });

  app.use(requestId());
  app.use(accessLog(log));
  app.use(
    "/v1/*",
    bodyLimit({ maxSize: MAX_BODY_BYTES, onError: (c) => problem(c, PROBLEMS.payloadTooLarge) }),
  );

  // Auth API key, rate limit, dan CORS menyusul di langkah 4.
  app.get("/v1/health", (c) => c.json({ status: "ok" }));
  app.route("/v1", nikRoutes({ now }));

  app.notFound(notFoundHandler);
  app.onError(errorHandler(log));

  return app;
}

export type App = ReturnType<typeof createApp>;
