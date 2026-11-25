import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("GET /v1/health", () => {
  it("returns ok", async () => {
    const res = await createApp({ log: () => undefined }).request("/v1/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });
});
