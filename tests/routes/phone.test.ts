import { describe, expect, it } from "vitest";
import { OPERATOR_HINT_NOTE } from "../../src/core/phone.js";
import { expectProblem, setupApp } from "../helpers/app.js";

const PHONE = "0812-3456-7890";
const DIGITS = "81234567890";

const post = (ctx: ReturnType<typeof setupApp>, body: unknown) =>
  ctx.post("/v1/phone/normalize", typeof body === "string" ? body : JSON.stringify(body));

describe("POST /v1/phone/normalize", () => {
  it("nomor mobile → E.164 + operator_hint dengan catatan", async () => {
    const res = await post(setupApp(), { phone: PHONE });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      format_valid: true,
      reasons: [],
      e164: "+6281234567890",
      national: "0812-3456-7890",
      type: "mobile",
      operator_hint: "Telkomsel",
      operator_hint_note: OPERATOR_HINT_NOTE,
    });
  });

  it("catatan menyebut MNP / tidak andal", () => {
    expect(OPERATOR_HINT_NOTE).toMatch(/MNP/);
    expect(OPERATOR_HINT_NOTE).toMatch(/not reliable/);
  });

  it("fixed line → tanpa operator_hint dan tanpa catatan", async () => {
    const body = (await (await post(setupApp(), { phone: "(021) 5551234" })).json()) as Record<string, unknown>;
    expect(body).toMatchObject({ format_valid: true, type: "fixed_line", operator_hint: null });
    expect(body).not.toHaveProperty("operator_hint_note");
  });

  it("format salah tetap 200 dengan format_valid=false", async () => {
    const res = await post(setupApp(), { phone: "+1 202 555 0143" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      format_valid: false,
      reasons: ["not_indonesian"],
      e164: null,
      national: null,
      type: null,
      operator_hint: null,
    });
  });

  it.each([
    ["phone tidak ada", {}],
    ["phone angka", { phone: 81234567890 }],
    ["field salah (nik)", { nik: PHONE }],
  ])("%s → 400 validation-error", async (_label, body) => {
    await expectProblem(await post(setupApp(), body), 400, "/problems/validation-error");
  });

  it("detail validasi tidak memantulkan nomor", async () => {
    const problem = await expectProblem(
      await post(setupApp(), { phone: 81234567890 }),
      400,
      "/problems/validation-error",
    );
    expect(problem.detail).toMatch(/^phone: /);
    expect(problem.detail).not.toContain(DIGITS);
  });

  it("butuh API key", async () => {
    const { app } = setupApp();
    const res = await app.request("/v1/phone/normalize", {
      method: "POST",
      body: JSON.stringify({ phone: PHONE }),
      headers: { "Content-Type": "application/json" },
    });
    await expectProblem(res, 401, "/problems/unauthorized");
  });

  it("Content-Type non-JSON → 415", async () => {
    const ctx = setupApp();
    const res = await ctx.post("/v1/phone/normalize", PHONE, { "Content-Type": "text/plain" });
    await expectProblem(res, 415, "/problems/unsupported-media-type");
  });

  it("GET dengan query string → 404 (data sensitif tidak lewat URL)", async () => {
    const ctx = setupApp();
    const res = await ctx.app.request(`/v1/phone/normalize?phone=${PHONE}`, { headers: ctx.auth });
    await expectProblem(res, 404, "/problems/not-found");
  });

  it("metering mencatat endpoint phone", async () => {
    const ctx = setupApp();
    await post(ctx, { phone: PHONE });
    expect(ctx.usage.events).toEqual([expect.objectContaining({ endpoint: "/v1/phone/normalize", statusClass: "2xx" })]);
  });

  it.each([
    ["sukses", { phone: PHONE }],
    ["format salah", { phone: "0812" }],
    ["validasi gagal", { phone: 81234567890 }],
    ["JSON rusak", `{"phone":"${PHONE}"`],
  ])("nomor tidak pernah ter-log: %s", async (_label, body) => {
    const ctx = setupApp();
    await post(ctx, body);
    const logs = JSON.stringify(ctx.logs);
    expect(ctx.logs.length).toBeGreaterThan(0);
    expect(logs).not.toContain(DIGITS);
    expect(logs).not.toContain("3456");
  });
});
