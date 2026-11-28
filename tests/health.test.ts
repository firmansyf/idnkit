import { describe, expect, it } from "vitest";
import { setupApp } from "./helpers/app.js";

describe("GET /v1/health", () => {
  it("publik: ok tanpa API key", async () => {
    const { app, usage } = setupApp();
    const res = await app.request("/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("X-RateLimit-Limit")).toBeNull();
    expect(usage.events).toEqual([]);
  });

  it("access log mencatat endpoint /v1/health, bukan pola middleware", async () => {
    const { app, logs } = setupApp();
    await app.request("/v1/health");
    expect(logs).toEqual([expect.objectContaining({ event: "request", endpoint: "/v1/health", status: 200 })]);
  });
});

describe("endpoint di log", () => {
  it("404 dicatat sebagai (unmatched), bukan path mentah", async () => {
    const { app, logs, auth } = setupApp();
    await app.request("/v1/rahasia-3171014501900001", { headers: auth });
    expect(logs).toEqual([expect.objectContaining({ endpoint: "(unmatched)", status: 404 })]);
  });

  it("401 dari middleware auth tetap dicatat dengan endpoint yang diminta", async () => {
    const { app, logs } = setupApp();
    await app.request("/v1/nik/parse", { method: "POST", body: "{}" });
    expect(logs).toEqual([expect.objectContaining({ endpoint: "/v1/nik/parse", status: 401 })]);
  });
});
