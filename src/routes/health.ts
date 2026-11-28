import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";

const HealthResult = z.object({ status: z.literal("ok") }).openapi("HealthResult", { example: { status: "ok" } });

export const healthRoute = createRoute({
  method: "get",
  path: "/health",
  operationId: "health",
  summary: "Health check",
  security: [],
  responses: {
    200: { description: "OK", content: { "application/json": { schema: HealthResult } } },
  },
});

export function healthRoutes() {
  const router = new OpenAPIHono();
  router.openapi(healthRoute, (c) => c.json({ status: "ok" as const }, 200));
  return router;
}
