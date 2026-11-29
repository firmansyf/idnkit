# idnkit

<p align="center">
  <img src="./assets/yf-labs-logo.svg" alt="YF Labs" width="380" />
</p>

<p align="center">
  <img src="./assets/icon.svg" alt="YF Labs" width="20" height="20" style="vertical-align: -3px;" />
  <b>idnkit is under active development by <a href="https://github.com/firmansyf">YF Labs</a></b><br>
  <sub>Validasi dan parsing format data Indonesia: NIK, nomor HP, plat nomor, NPWP.</sub>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Status-Under%20Development-blue" alt="Status: Under Development" />
  <img src="https://img.shields.io/badge/Developed%20by-YF%20Labs-indigo" alt="Developed by YF Labs" />
  <img src="https://img.shields.io/npm/v/@yusuf-dev/idnkit" alt="npm version" />
  <img src="https://img.shields.io/badge/License-MIT-yellow" alt="License: MIT" />
  <img src="https://img.shields.io/badge/Node.js-%3E%3D24-brightgreen" alt="Node.js >= 24" />
</p>

---

API dan paket npm untuk **validasi format dan parsing struktur** data Indonesia:
NIK, nomor HP, plat nomor kendaraan, dan NPWP.

> **Penting:** idnkit hanya memeriksa *format*. idnkit **tidak** memverifikasi identitas dan tidak
> terhubung ke Dukcapil maupun DJP. Hasil `format_valid: true` bukan bukti bahwa sebuah NIK/NPWP
> terdaftar atau sah secara resmi.

## Status

Tahap awal (v0.1.0). Semua endpoint (NIK, nomor HP, plat nomor, NPWP) sudah tersedia dan memerlukan API key.

| Endpoint                   | Status       |
| -------------------------- | ------------ |
| `GET  /v1/health`          | ✅ tersedia  |
| `POST /v1/nik/parse`       | ✅ tersedia  |
| `POST /v1/phone/normalize` | ✅ tersedia  |
| `POST /v1/plate/parse`     | ✅ tersedia  |
| `POST /v1/npwp/validate`   | ✅ tersedia  |

Kontrak API ada di [`openapi.yaml`](./openapi.yaml), dihasilkan dari skema Zod (`pnpm openapi:generate`).
Saat server berjalan, dokumentasi interaktif ada di `/docs` dan spesifikasi JSON di `/openapi.json`.

## Paket npm

Logika validasi juga tersedia sebagai paket npm [`@yusuf-dev/idnkit`](./packages/idnkit) (MIT),
tanpa HTTP atau database. Repo ini adalah monorepo pnpm: `packages/idnkit` (paket) dan `src/` (API).

## Prinsip

- **Privasi:** payload (NIK, nomor HP, dsb.) tidak disimpan dan tidak di-log.
- **Data sensitif hanya lewat POST + JSON body**, tidak pernah lewat query string atau path.
- **Stateless:** database hanya untuk API key dan metering pemakaian.
- **Error** mengikuti [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) (`application/problem+json`).

## Stack

Node.js 24 · TypeScript (strict) · [Hono](https://hono.dev) + `@hono/zod-openapi` · Zod · Vitest · ESLint · Docker · GitHub Actions

## Memulai

Prasyarat: Node.js 24 (lihat `.nvmrc`) dan pnpm 11 (`corepack enable`).

```bash
pnpm install
pnpm dev          # http://localhost:3000
curl localhost:3000/v1/health
```

### Perintah

| Perintah             | Fungsi                                  |
| -------------------- | --------------------------------------- |
| `pnpm dev`           | Dev server dengan auto-reload (tsx)     |
| `pnpm test`          | Menjalankan test (Vitest)               |
| `pnpm test:coverage` | Test dengan laporan coverage            |
| `pnpm lint`          | ESLint                                  |
| `pnpm typecheck`     | Pemeriksaan tipe (`tsc --noEmit`)       |
| `pnpm build`         | Kompilasi ke `dist/`                    |
| `pnpm openapi:generate` | Tulis ulang `openapi.yaml` dari skema Zod |
| `pnpm start`         | Menjalankan hasil build                 |

### Docker

```bash
docker build -t idnkit-api .
docker run --rm -p 3000:3000 idnkit-api
```

## Struktur

```
packages/idnkit/  # paket npm: logika murni + data berversi
src/
  app.ts        # Hono app, middleware, routes
  server.ts     # entrypoint
  routes/       # handler tipis yang memanggil paket idnkit
  middleware/   # auth, rate limit, request-id, error handler
  lib/          # utilitas bersama (format error, dsb.)
tests/
```

## <img src="./assets/icon.svg" alt="YF Labs" width="22" height="22" style="vertical-align: -3px;" /> About YF Labs

idnkit is engineered under **YF Labs** (Research & Developer Tooling) by Yusuf Firmansyah, focused on crafting modern, high-performance developer tools with exceptional developer experience.

## Lisensi

MIT License

Copyright (c) 2026 Yusuf Firmansyah

Lihat [`LICENSE`](./LICENSE). Data wilayah administrasi di paket npm berasal dari pihak ketiga
(MIT, lihat [`packages/idnkit/THIRD_PARTY_NOTICES.md`](./packages/idnkit/THIRD_PARTY_NOTICES.md)).
