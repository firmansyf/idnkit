import { OpenAPIHono } from "@hono/zod-openapi";

// Kerangka aplikasi. Middleware (request-id, error handler, auth, rate limit, body limit, CORS)
// dan route /v1/* ditambahkan di langkah berikutnya sesuai CLAUDE.md.
export function createApp() {
  const app = new OpenAPIHono();

  app.get("/v1/health", (c) => c.json({ status: "ok" }));

  return app;
}

export type App = ReturnType<typeof createApp>;
