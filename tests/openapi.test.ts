import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { renderOpenApiYaml } from "../src/cli/openapi.js";
import { buildOpenApiDocument } from "../src/openapi.js";
import { setupApp } from "./helpers/app.js";

type Doc = ReturnType<typeof buildOpenApiDocument>;
interface Op {
  security?: unknown[];
  requestBody?: unknown;
  responses: Record<string, unknown>;
}
interface SchemaObject {
  example?: unknown;
  properties?: Record<string, { examples?: unknown[] }>;
}

const doc = (): Doc => buildOpenApiDocument(setupApp().app);
const operations = (d: Doc) =>
  Object.entries(d.paths ?? {}).flatMap(([path, item]) =>
    Object.entries(item as Record<string, Op>).map(([method, op]) => ({ path, method, op })),
  );

describe("OpenAPI", () => {
  it("openapi.yaml di repo sama dengan hasil generate dari skema Zod", () => {
    expect(readFileSync(new URL("../openapi.yaml", import.meta.url), "utf8")).toBe(renderOpenApiYaml());
  });

  it("semua endpoint tercatat", () => {
    expect(operations(doc()).map((o) => `${o.method.toUpperCase()} ${o.path}`).sort()).toEqual([
      "GET /v1/health",
      "POST /v1/nik/parse",
      "POST /v1/npwp/validate",
      "POST /v1/phone/normalize",
      "POST /v1/plate/parse",
    ]);
  });

  it("auth bearer global; hanya health yang publik", () => {
    const d = doc();
    expect(d.security).toEqual([{ bearerAuth: [] }]);
    for (const { path, op } of operations(d)) {
      if (path === "/v1/health") expect(op.security).toEqual([]);
      else expect(op.security).toBeUndefined();
    }
  });

  it("endpoint data sensitif hanya POST dengan body JSON", () => {
    for (const { path, method, op } of operations(doc())) {
      if (path === "/v1/health") continue;
      expect(method).toBe("post");
      expect(op.requestBody).toMatchObject({ required: true, content: { "application/json": {} } });
      expect(Object.keys(op.responses).sort()).toEqual(["200", "400", "401", "413", "415", "429"]);
    }
  });

  it("setiap skema request/response punya contoh", () => {
    const schemas = doc().components?.schemas ?? {};
    for (const [name, schema] of Object.entries(schemas) as [string, Record<string, unknown>][]) {
      const hasExample =
        "example" in schema ||
        Object.values((schema.properties ?? {}) as Record<string, Record<string, unknown>>).some((p) => "examples" in p);
      expect(hasExample, `${name} tidak punya contoh`).toBe(true);
    }
  });
});

describe("contoh di OpenAPI = respons nyata", () => {
  const cases = [
    ["/v1/nik/parse", "NikRequest", "nik", "NikResult"],
    ["/v1/phone/normalize", "PhoneRequest", "phone", "PhoneResult"],
    ["/v1/plate/parse", "PlateRequest", "plate", "PlateResult"],
    ["/v1/npwp/validate", "NpwpRequest", "npwp", "NpwpResult"],
  ] as const;

  it.each(cases)("%s", async (path, requestSchema, field, resultSchema) => {
    const schemas = doc().components?.schemas as Record<string, SchemaObject>;
    const requestExample = schemas[requestSchema]?.properties?.[field]?.examples?.[0];
    expect(typeof requestExample).toBe("string");
    const ctx = setupApp();
    const res = await ctx.post(path, JSON.stringify({ [field]: requestExample }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(schemas[resultSchema]?.example);
  });
});

describe("dokumentasi publik", () => {
  it("GET /openapi.json tanpa API key", async () => {
    const res = await setupApp().app.request("/openapi.json");
    expect(res.status).toBe(200);
    expect(((await res.json()) as Doc).openapi).toBe("3.1.0");
  });

  it("GET /docs (Scalar) tanpa API key", async () => {
    const res = await setupApp().app.request("/docs");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toMatch(/text\/html/);
    const html = await res.text();
    expect(html).toContain("/openapi.json");
    // UI dimuat dari CDN dengan versi yang di-pin.
    expect(html).toMatch(/cdn\.jsdelivr\.net\/npm\/@scalar\/api-reference@\d+\.\d+\.\d+/);
  });

  it("openapi.yaml valid YAML dengan header peringatan", () => {
    const text = readFileSync(new URL("../openapi.yaml", import.meta.url), "utf8");
    expect(text.startsWith("# Dihasilkan dari skema Zod")).toBe(true);
    expect((parse(text) as Doc).info.title).toBe("idnkit API");
  });
});
