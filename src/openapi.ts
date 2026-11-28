import type { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";
import type { Env } from "hono";

const SCALAR_CDN = "https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.85.0";

type OpenApiConfig = Parameters<OpenAPIHono["getOpenAPI31Document"]>[0];

/**
 * Konfigurasi dokumen OpenAPI. Spesifikasi dihasilkan dari skema Zod di routes/;
 * `openapi.yaml` di root adalah hasil generate (`pnpm openapi:generate`) dan dicek oleh test.
 */
export const OPENAPI_CONFIG: OpenApiConfig = {
  openapi: "3.1.0",
  info: {
    title: "idnkit API",
    version: "0.1.0",
    description:
      "Validasi dan parsing FORMAT data Indonesia. API ini TIDAK memverifikasi identitas\n" +
      "dan tidak terhubung ke Dukcapil/DJP. Payload tidak disimpan dan tidak di-log.\n",
  },
  servers: [{ url: "https://api.example.com" }],
  security: [{ bearerAuth: [] }],
};

export function registerOpenApi<E extends Env>(app: OpenAPIHono<E>): void {
  app.openAPIRegistry.registerComponent("securitySchemes", "bearerAuth", {
    type: "http",
    scheme: "bearer",
    description: "API key: `Authorization: Bearer idk_...`",
  });

  // Publik (di luar /v1, jadi tidak melewati middleware auth).
  app.doc31("/openapi.json", OPENAPI_CONFIG);
  // Versi UI Scalar di-pin: tanpa pin, CDN selalu memuat versi terbaru (risiko supply chain).
  app.get("/docs", Scalar({ url: "/openapi.json", pageTitle: "idnkit API", cdn: SCALAR_CDN }));
}

/** Dokumen OpenAPI 3.1 dari app (untuk generate openapi.yaml dan test). */
export function buildOpenApiDocument<E extends Env>(app: OpenAPIHono<E>) {
  return app.getOpenAPI31Document(OPENAPI_CONFIG);
}
