import { describe, expect, it } from "vitest";
import { parseCorsOrigins } from "../../src/lib/cors.js";
import { setupApp } from "../helpers/app.js";

const ALLOWED = "https://app.example.com";
const OTHER = "https://evil.example.net";
const NIK_BODY = JSON.stringify({ nik: "3171014501900001" });

const preflight = (ctx: ReturnType<typeof setupApp>, origin: string, path = "/v1/nik/parse") =>
  ctx.app.request(path, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, content-type",
    },
  });

describe("parseCorsOrigins", () => {
  it.each([undefined, "", "  ", ",, ,"])("%j → [] (tanpa CORS)", (value) => {
    expect(parseCorsOrigins(value)).toEqual([]);
  });

  it("memisah koma, memangkas spasi, membuang duplikat", () => {
    expect(parseCorsOrigins(" https://a.example.com, http://localhost:5173 ,https://a.example.com")).toEqual([
      "https://a.example.com",
      "http://localhost:5173",
    ]);
  });

  it.each(["*", "null", "NULL", "https://a.example.com,*"])("%j ditolak", (value) => {
    expect(() => parseCorsOrigins(value)).toThrow(/tidak boleh/);
  });

  it.each([
    ["path", "https://a.example.com/app"],
    ["garis miring di akhir", "https://a.example.com/"],
    ["skema bukan http(s)", "ftp://a.example.com"],
    ["huruf besar (origin dinormalisasi jadi kecil)", "https://A.example.com"],
    ["port default ditulis", "https://a.example.com:443"],
  ])("%s → ditolak", (_label, value) => {
    expect(() => parseCorsOrigins(value)).toThrow(/origin persis/);
  });

  it("bukan URL → ditolak", () => {
    expect(() => parseCorsOrigins("app.example.com")).toThrow(/bukan origin yang valid/);
  });
});

describe("CORS dengan origin yang diizinkan", () => {
  const setup = () => setupApp({ corsOrigins: [ALLOWED] });

  it("preflight → 204 tanpa API key, header eksplisit", async () => {
    const res = await preflight(setup(), ALLOWED);
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED);
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("GET,POST");
    expect(res.headers.get("Access-Control-Allow-Headers")).toBe("Authorization,Content-Type,X-Request-Id");
    expect(res.headers.get("Access-Control-Max-Age")).toBe("600");
    expect(res.headers.get("Access-Control-Allow-Credentials")).toBeNull();
    expect(res.headers.get("Vary")).toMatch(/Origin/);
  });

  it("preflight tidak memantulkan header yang tidak diizinkan", async () => {
    const ctx = setup();
    const res = await ctx.app.request("/v1/nik/parse", {
      method: "OPTIONS",
      headers: { Origin: ALLOWED, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "x-evil" },
    });
    expect(res.headers.get("Access-Control-Allow-Headers")).not.toMatch(/x-evil/i);
  });

  it("preflight tidak memakai kuota atau tercatat di metering", async () => {
    const ctx = setup();
    await preflight(ctx, ALLOWED);
    expect(ctx.usage.events).toEqual([]);
  });

  it("request POST → header CORS + header yang diekspos", async () => {
    const ctx = setup();
    const res = await ctx.post("/v1/nik/parse", NIK_BODY, { Origin: ALLOWED });
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED);
    expect(res.headers.get("Access-Control-Expose-Headers")).toBe(
      "X-Request-Id,X-RateLimit-Limit,X-RateLimit-Remaining,Retry-After",
    );
    expect(res.headers.get("Vary")).toMatch(/Origin/);
  });

  it("respons error (401) juga membawa header CORS agar browser bisa membaca problem+json", async () => {
    const ctx = setup();
    const res = await ctx.app.request("/v1/nik/parse", {
      method: "POST",
      body: NIK_BODY,
      headers: { Origin: ALLOWED, "Content-Type": "application/json" },
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED);
  });

  it("respons 500 juga membawa header CORS", async () => {
    const ctx = setupApp({
      corsOrigins: [ALLOWED],
      apiKeys: { findByHash: () => Promise.reject(new Error("db down")) },
    });
    const res = await ctx.post("/v1/nik/parse", NIK_BODY, { Origin: ALLOWED });
    expect(res.status).toBe(500);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED);
  });

  it("health juga bisa dipanggil dari browser", async () => {
    const res = await setup().app.request("/v1/health", { headers: { Origin: ALLOWED } });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ALLOWED);
  });
});

describe("CORS dengan origin lain", () => {
  const setup = () => setupApp({ corsOrigins: [ALLOWED] });

  it("preflight dari origin asing → tanpa Access-Control-Allow-Origin", async () => {
    const res = await preflight(setup(), OTHER);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("request dari origin asing tetap diproses server (CORS bukan auth) tapi tanpa header CORS", async () => {
    const ctx = setup();
    const res = await ctx.post("/v1/nik/parse", NIK_BODY, { Origin: OTHER });
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("origin mirip tidak lolos (subdomain, skema, port)", async () => {
    for (const origin of ["https://app.example.com.evil.net", "http://app.example.com", "https://app.example.com:8443"]) {
      const res = await preflight(setup(), origin);
      expect(res.headers.get("Access-Control-Allow-Origin"), origin).toBeNull();
    }
  });
});

describe("tanpa CORS_ORIGINS", () => {
  it("tidak ada header CORS sama sekali", async () => {
    const ctx = setupApp();
    const res = await ctx.post("/v1/nik/parse", NIK_BODY, { Origin: ALLOWED });
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    expect(res.headers.get("Access-Control-Expose-Headers")).toBeNull();
  });

  it("preflight tidak dijawab sebagai CORS (jatuh ke auth → 401)", async () => {
    const res = await preflight(setupApp(), ALLOWED);
    expect(res.status).toBe(401);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
