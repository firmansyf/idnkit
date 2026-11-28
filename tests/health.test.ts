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
});
