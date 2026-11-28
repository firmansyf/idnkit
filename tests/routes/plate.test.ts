import { describe, expect, it } from "vitest";
import { PLATE_DATA_VERSION } from "../../src/core/plate.js";
import { expectProblem, setupApp } from "../helpers/app.js";

const post = (ctx: ReturnType<typeof setupApp>, body: unknown) =>
  ctx.post("/v1/plate/parse", typeof body === "string" ? body : JSON.stringify(body));

describe("POST /v1/plate/parse", () => {
  it("plat valid → snake_case + data_version", async () => {
    const res = await post(setupApp(), { plate: "d 1234 xy" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      format_valid: true,
      reasons: [],
      region_code: "D",
      region_name: "Bandung, Cimahi, Bandung Barat",
      province: "Jawa Barat",
      number: "1234",
      suffix: "XY",
      normalized: "D 1234 XY",
      data_version: PLATE_DATA_VERSION,
    });
  });

  it("format salah tetap 200 dengan format_valid=false", async () => {
    const res = await post(setupApp(), { plate: "1234" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ format_valid: false, reasons: ["invalid_format"], region_code: null });
  });

  it("NRKB khusus → special_plate_unsupported", async () => {
    const body = (await (await post(setupApp(), { plate: "RI 1" })).json()) as Record<string, unknown>;
    expect(body).toMatchObject({ format_valid: false, reasons: ["special_plate_unsupported"], region_code: "RI" });
  });

  it.each([
    ["plate tidak ada", {}],
    ["plate angka", { plate: 1234 }],
  ])("%s → 400 validation-error", async (_label, body) => {
    await expectProblem(await post(setupApp(), body), 400, "/problems/validation-error");
  });

  it("butuh API key", async () => {
    const { app } = setupApp();
    const res = await app.request("/v1/plate/parse", {
      method: "POST",
      body: JSON.stringify({ plate: "B 1234 ABC" }),
      headers: { "Content-Type": "application/json" },
    });
    await expectProblem(res, 401, "/problems/unauthorized");
  });

  it("metering mencatat endpoint plate", async () => {
    const ctx = setupApp();
    await post(ctx, { plate: "B 1234 ABC" });
    expect(ctx.usage.events).toEqual([expect.objectContaining({ endpoint: "/v1/plate/parse", statusClass: "2xx" })]);
  });

  it.each([
    ["sukses", { plate: "B 4321 QWE" }],
    ["format salah", { plate: "B 4321 QWER" }],
    ["JSON rusak", '{"plate":"B 4321 QWE"'],
  ])("plat tidak pernah ter-log: %s", async (_label, body) => {
    const ctx = setupApp();
    await post(ctx, body);
    const logs = JSON.stringify(ctx.logs);
    expect(ctx.logs.length).toBeGreaterThan(0);
    expect(logs).not.toContain("4321");
    expect(logs).not.toContain("QWE");
  });
});
