import { describe, expect, it } from "vitest";
import { REGION_DATA_VERSION } from "@yusuf-dev/idnkit";
import { MAX_BODY_BYTES } from "../../src/app.js";
import type { LogEntry } from "../../src/lib/logger.js";
import { expectProblem, setupApp } from "../helpers/app.js";

const NIK = "3171014501900001";

function setup(opts: { now?: () => Date } = {}) {
  const ctx = setupApp(opts.now ? { now: opts.now } : {});
  // `headers` menggantikan Content-Type default (untuk menguji 415); Authorization selalu dikirim.
  const post = (body: string, headers: Record<string, string> = { "Content-Type": "application/json" }) =>
    ctx.app.request("/v1/nik/parse", { method: "POST", body, headers: { ...ctx.auth, ...headers } });
  const get = (path: string) => ctx.app.request(path, { headers: ctx.auth });
  return { ...ctx, post, get };
}

describe("POST /v1/nik/parse — sukses", () => {
  it("mengembalikan hasil parsing dalam snake_case", async () => {
    const { post } = setup();
    const res = await post(JSON.stringify({ nik: NIK }));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toMatch(/^application\/json/);
    expect(await res.json()).toEqual({
      format_valid: true,
      reasons: [],
      region: {
        province_code: "31",
        regency_code: "71",
        district_code: "01",
        province_name: "Daerah Khusus Ibukota Jakarta",
        regency_name: "Kota Administrasi Jakarta Pusat",
        district_name: "Gambir",
      },
      birth_date: "1990-01-05",
      birth_year_ambiguous: false,
      birth_year_candidates: [1990],
      gender: "female",
      serial: "0001",
      data_version: REGION_DATA_VERSION,
    });
  });

  it("kode wilayah lama (sebelum pemekaran) → nama null, format tetap valid", async () => {
    const { post } = setup();
    const body = (await (await post(JSON.stringify({ nik: "9101011508900001" }))).json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      format_valid: true,
      region: { province_code: "91", province_name: "Papua", regency_name: null, district_name: null },
    });
  });

  it("tahun ambigu → birth_date null + kandidat", async () => {
    const { post } = setup();
    const body = (await (await post(JSON.stringify({ nik: "3171011508100001" }))).json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      format_valid: true,
      birth_date: null,
      birth_year_ambiguous: true,
      birth_year_candidates: [1910, 2010],
    });
  });

  it("memakai jam dari dependensi `now`", async () => {
    const { post } = setup({ now: () => new Date("2011-01-01T00:00:00Z") });
    const body = (await (await post(JSON.stringify({ nik: "3171011508100001" }))).json()) as Record<string, unknown>;
    expect(body.birth_year_candidates).toEqual([1910, 2010]);
    const { post: postEarly } = setup({ now: () => new Date("2010-08-14T00:00:00Z") });
    const early = (await (await postEarly(JSON.stringify({ nik: "3171011508100001" }))).json()) as Record<
      string,
      unknown
    >;
    expect(early.birth_year_candidates).toEqual([1910]);
  });

  it("format salah tetap 200 dengan format_valid=false (bukan error HTTP)", async () => {
    const { post } = setup();
    const res = await post(JSON.stringify({ nik: "12345" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      format_valid: false,
      reasons: ["invalid_length"],
      birth_date: null,
      birth_year_ambiguous: false,
      birth_year_candidates: [],
      gender: null,
      data_version: REGION_DATA_VERSION,
    });
  });

  it("menerima Content-Type JSON dengan charset dan suffix +json", async () => {
    const { post } = setup();
    expect((await post(JSON.stringify({ nik: NIK }), { "Content-Type": "application/json; charset=utf-8" })).status).toBe(200);
    expect((await post(JSON.stringify({ nik: NIK }), { "Content-Type": "application/vnd.api+json" })).status).toBe(200);
  });

  it("field tambahan diabaikan", async () => {
    const { post } = setup();
    expect((await post(JSON.stringify({ nik: NIK, extra: 1 }))).status).toBe(200);
  });
});

describe("POST /v1/nik/parse — error (RFC 9457)", () => {
  it.each([
    ["nik tidak ada", "{}"],
    ["nik bukan string", JSON.stringify({ nik: 3171014501900001 })],
    ["nik null", JSON.stringify({ nik: null })],
    ["body array", "[]"],
    ["body null", "null"],
    ["body string", JSON.stringify(NIK)],
  ])("%s → 400 validation-error", async (_label, body) => {
    const { post } = setup();
    const problem = await expectProblem(await post(body), 400, "/problems/validation-error");
    expect(typeof problem.detail).toBe("string");
  });

  it("detail validasi menyebut field, tanpa nilai input", async () => {
    const { post } = setup();
    const problem = await expectProblem(
      await post(JSON.stringify({ nik: 3171014501900001 })),
      400,
      "/problems/validation-error",
    );
    expect(problem.detail).toMatch(/^nik: /);
    expect(problem.detail).not.toContain("3171014501900001");
  });

  it("JSON rusak → 400 malformed-json tanpa memantulkan isi body", async () => {
    const { post } = setup();
    const res = await post(`{"nik": "${NIK}"`);
    const problem = await expectProblem(res, 400, "/problems/malformed-json");
    expect(JSON.stringify(problem)).not.toContain(NIK);
  });

  it.each([
    ["tanpa Content-Type", {}],
    ["text/plain", { "Content-Type": "text/plain" }],
    ["form", { "Content-Type": "application/x-www-form-urlencoded" }],
  ])("%s → 415", async (_label, headers) => {
    const { post } = setup();
    await expectProblem(await post(JSON.stringify({ nik: NIK }), headers), 415, "/problems/unsupported-media-type");
  });

  it(`body > ${String(MAX_BODY_BYTES)} byte → 413`, async () => {
    const { post } = setup();
    const body = JSON.stringify({ nik: NIK, pad: "x".repeat(MAX_BODY_BYTES) });
    await expectProblem(await post(body), 413, "/problems/payload-too-large");
  });

  it("body tepat di batas masih diterima", async () => {
    const { post } = setup();
    const base = JSON.stringify({ nik: NIK, pad: "" });
    const body = JSON.stringify({ nik: NIK, pad: "x".repeat(MAX_BODY_BYTES - base.length) });
    expect(body.length).toBe(MAX_BODY_BYTES);
    expect((await post(body)).status).toBe(200);
  });

  it("GET tidak didukung (data sensitif tidak lewat query string) → 404", async () => {
    const { get } = setup();
    await expectProblem(await get(`/v1/nik/parse?nik=${NIK}`), 404, "/problems/not-found");
  });

  it("route tidak dikenal → 404", async () => {
    const { get } = setup();
    await expectProblem(await get("/v1/tidak-ada"), 404, "/problems/not-found");
  });

  it("error tak terduga → 500 generik", async () => {
    const { post, logs } = setup({
      now: () => {
        throw new TypeError("boom");
      },
    });
    const problem = await expectProblem(await post(JSON.stringify({ nik: NIK })), 500, "/problems/internal-error");
    expect(problem.detail).toBeUndefined();
    expect(logs).toContainEqual(
      expect.objectContaining({ event: "unhandled_error", endpoint: "/v1/nik/parse", error_name: "TypeError" }),
    );
  });
});

describe("request-id", () => {
  it("dibuat otomatis (UUID) dan dikembalikan di header", async () => {
    const { post } = setup();
    const res = await post(JSON.stringify({ nik: NIK }));
    expect(res.headers.get("X-Request-Id")).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("X-Request-Id dari klien dipakai jika aman", async () => {
    const { post } = setup();
    const res = await post(JSON.stringify({}), { "Content-Type": "application/json", "X-Request-Id": "client-abc_123" });
    expect(res.headers.get("X-Request-Id")).toBe("client-abc_123");
    expect(((await res.json()) as { request_id: string }).request_id).toBe("client-abc_123");
  });

  it("X-Request-Id dengan karakter tidak aman diganti", async () => {
    const { post } = setup();
    const res = await post(JSON.stringify({ nik: NIK }), {
      "Content-Type": "application/json",
      "X-Request-Id": "<script>",
    });
    expect(res.headers.get("X-Request-Id")).not.toBe("<script>");
  });
});

describe("logging — payload tidak pernah ter-log", () => {
  const payloadRequests: [string, () => Promise<{ logs: LogEntry[] }>][] = [
    ["sukses", async () => { const s = setup(); await s.post(JSON.stringify({ nik: NIK })); return s; }],
    ["validasi gagal", async () => { const s = setup(); await s.post(JSON.stringify({ nik: Number(NIK) })); return s; }],
    ["JSON rusak", async () => { const s = setup(); await s.post(`{"nik":"${NIK}`); return s; }],
    ["415", async () => { const s = setup(); await s.post(NIK, { "Content-Type": "text/plain" }); return s; }],
    ["query string", async () => { const s = setup(); await s.get(`/v1/nik/parse?nik=${NIK}`); return s; }],
    [
      "error dengan pesan berisi payload",
      async () => {
        const s = setup({ now: () => { throw new Error(`gagal untuk ${NIK}`); } });
        await s.post(JSON.stringify({ nik: NIK }));
        return s;
      },
    ],
  ];

  it.each(payloadRequests)("%s", async (_label, run) => {
    const { logs } = await run();
    expect(logs.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain(NIK);
    expect(serialized).not.toContain(NIK.slice(0, 12));
  });

  it("access log hanya berisi field yang diizinkan", async () => {
    const { post, logs } = setup();
    await post(JSON.stringify({ nik: NIK }));
    const entry = logs.find((e) => e.event === "request");
    expect(entry).toBeDefined();
    expect(Object.keys(entry ?? {}).sort()).toEqual(
      ["api_key_id", "endpoint", "event", "latency_ms", "method", "request_id", "status"].sort(),
    );
    expect(entry).toMatchObject({ endpoint: "/v1/nik/parse", method: "POST", status: 200 });
  });
});
