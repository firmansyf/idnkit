# idnkit

API dan (nanti) paket npm untuk **validasi format dan parsing struktur** data Indonesia:
NIK, nomor HP, plat nomor kendaraan, dan NPWP.

> **Penting:** idnkit hanya memeriksa *format*. idnkit **tidak** memverifikasi identitas dan tidak
> terhubung ke Dukcapil maupun DJP. Hasil `format_valid: true` bukan bukti bahwa sebuah NIK/NPWP
> terdaftar atau sah secara resmi.

## Status

Tahap awal (v0.1.0). Parsing NIK dan normalisasi nomor HP sudah tersedia (perlu API key); plat dan NPWP menyusul.

| Endpoint                   | Status       |
| -------------------------- | ------------ |
| `GET  /v1/health`          | ✅ tersedia  |
| `POST /v1/nik/parse`       | ✅ tersedia  |
| `POST /v1/phone/normalize` | ✅ tersedia  |
| `POST /v1/plate/parse`     | 🚧 rencana   |
| `POST /v1/npwp/validate`   | 🚧 rencana   |

Kontrak API awal ada di [`openapi.yaml`](./openapi.yaml).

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
| `pnpm start`         | Menjalankan hasil build                 |

### Docker

```bash
docker build -t idnkit-api .
docker run --rm -p 3000:3000 idnkit-api
```

## Struktur

```
src/
  app.ts        # Hono app, middleware, routes
  server.ts     # entrypoint
  core/         # logika murni tanpa HTTP/DB (akan diekstrak jadi paket npm)
  data/         # data berversi (kode wilayah, kode plat)
  routes/       # handler tipis yang memanggil core/
  middleware/   # auth, rate limit, request-id, error handler
  lib/          # utilitas bersama (format error, dsb.)
tests/
```
