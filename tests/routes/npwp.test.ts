import { describe, expect, it } from "vitest";
import { expectProblem, setupApp } from "../helpers/app.js";

const post = (ctx: ReturnType<typeof setupApp>, body: unknown) =>
  ctx.post("/v1/npwp/validate", typeof body === "string" ? body : JSON.stringify(body));

describe("POST /v1/npwp/validate", () => {
  it("NPWP 15 digit → legacy_15", async () => {
    const res = await post(setupApp(), { npwp: "012345678901000" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      format_valid: true,
      reasons: [],
      format: "legacy_15",
      normalized: "01.234.567.8-901.000",
      npwp16_type: null,
    });
  });

  it("NPWP 16 digit berbentuk NIK → npwp16_type nik", async () => {
    const body = (await (await post(setupApp(), { npwp: "3171014501900001" })).json()) as Record<string, unknown>;
    expect(body).toMatchObject({ format_valid: true, format: "new_16", npwp16_type: "nik" });
  });

  it("NIK tidak valid memakai tanggal acuan dari `now`", async () => {
    // 15 Agustus 2030: di 2026 hanya 1930 mungkin; tanggal tetap valid → format valid.
    const ok = (await (await post(setupApp(), { npwp: "3171011508300001" })).json()) as Record<string, unknown>;
    expect(ok.format_valid).toBe(true);
    // 31 Feb tidak pernah valid.
    const bad = (await (await post(setupApp(), { npwp: "3171013102900001" })).json()) as Record<string, unknown>;
    expect(bad).toMatchObject({ format_valid: false, reasons: ["invalid_nik"] });
  });

  it("format salah tetap 200", async () => {
    const res = await post(setupApp(), { npwp: "123" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ format_valid: false, reasons: ["invalid_length"] });
  });

  it.each([
    ["npwp tidak ada", {}],
    ["npwp angka", { npwp: 12345678901000 }],
  ])("%s → 400 validation-error", async (_label, body) => {
    await expectProblem(await post(setupApp(), body), 400, "/problems/validation-error");
  });

  it("butuh API key", async () => {
    const { app } = setupApp();
    const res = await app.request("/v1/npwp/validate", {
      method: "POST",
      body: JSON.stringify({ npwp: "012345678901000" }),
      headers: { "Content-Type": "application/json" },
    });
    await expectProblem(res, 401, "/problems/unauthorized");
  });

  it("metering mencatat endpoint npwp", async () => {
    const ctx = setupApp();
    await post(ctx, { npwp: "012345678901000" });
    expect(ctx.usage.events).toEqual([expect.objectContaining({ endpoint: "/v1/npwp/validate", statusClass: "2xx" })]);
  });

  it.each([
    ["sukses", { npwp: "987654321012000" }],
    ["NIK", { npwp: "3171014501900001" }],
    ["format salah", { npwp: "98765432101" }],
    ["JSON rusak", '{"npwp":"987654321012000"'],
  ])("NPWP tidak pernah ter-log: %s", async (_label, body) => {
    const ctx = setupApp();
    await post(ctx, body);
    const logs = JSON.stringify(ctx.logs);
    expect(ctx.logs.length).toBeGreaterThan(0);
    expect(logs).not.toContain("98765432101");
    expect(logs).not.toContain("3171014501900001");
  });
});
