# idnkit

Nama produk: **idnkit**. Public API + paket npm untuk validasi dan parsing data Indonesia
(NIK, nomor HP, plat nomor, NPWP). Target pengguna: developer yang butuh validasi format di form/backend.

Penamaan:
- Paket npm inti (hasil ekstrak `core/`): `@yusuf-dev/idnkit` (folder `packages/idnkit`)
- Repo API hosted: `idnkit-api` — DITUNDA (keputusan 29 Nov 2026: belum dibuka untuk umum dalam waktu dekat).
  Kode API tetap dirawat (CI hijau). Sebelum dibuka: review keamanan, deploy, kebijakan privasi/syarat
  layanan (UU PDP 27/2022, NIK = data pribadi), cara pelanggan mendapat API key, endpoint `GET /v1/usage`.
- Status: nama tanpa scope `idnkit` DITOLAK npm saat publish (28 Nov 2026: "too similar to existing package pdfkit"),
  walau `npm view idnkit` 404. Dipakai scope akun npm `@yusuf-dev` (akun yang sama dengan `lumen-cli`). Domain dan merek dagang belum dicek.

## Prinsip produk (jangan dilanggar)

- Hanya validasi FORMAT dan parsing struktur. Bukan verifikasi identitas. Jangan pernah mengklaim
  bahwa NIK/NPWP "terdaftar" atau "valid secara resmi" — gunakan istilah `format_valid`.
- Jangan simpan atau log payload (NIK, nomor HP, dsb). Log hanya: request_id, endpoint, status, latency, api_key_id.
- Semua endpoint data sensitif memakai POST + JSON body. Jangan terima data sensitif lewat query string/path.
- Stateless untuk pemrosesan. Database hanya untuk API key dan metering pemakaian.

## Stack

- Runtime: Node.js (LTS) + TypeScript strict
- Framework: Hono + @hono/zod-openapi (spec dihasilkan dari skema Zod; `openapi.yaml` jadi acuan awal kontrak)
- Validasi: Zod
- DB: PostgreSQL + Prisma (hanya api_keys & usage)
- Phone: libphonenumber-js (jangan tulis ulang logika parsing nomor)
- Test: Vitest
- Infra: Docker + docker-compose, GitHub Actions (lint, typecheck, test, build)

## Struktur yang diinginkan

```
packages/
  idnkit/                # paket npm `@yusuf-dev/idnkit` (hasil ekstrak core/, langkah 7) — logika murni, TANPA HTTP/DB
    src/
      index.ts           # API publik paket
      nik.ts phone.ts plate.ts npwp.ts
      data/              # data versi (JSON) — kode plat, prefix operator
    tests/
src/                     # API hosted `idnkit-api`
  app.ts                 # Hono app, middleware, routes
  server.ts              # entrypoint
  openapi.ts             # konfigurasi OpenAPI + /docs
  routes/                # handler tipis, memanggil paket idnkit
  middleware/            # auth api key, rate limit, request-id, error handler
  lib/errors.ts          # format error RFC 9457 (Problem Details)
  db/                    # Prisma (api_keys & usage)
tests/
```

Aturan: paket `idnkit` harus fungsi murni dan 100% teruji. Route hanya validasi input -> panggil idnkit -> format output.
API mengimpor paket sebagai `@yusuf-dev/idnkit` (`workspace:*`). Dev/test/typecheck memakai source TS lewat export condition
`idnkit-source`; build produksi memakai `packages/idnkit/dist`.

## Konvensi API

- Prefix `/v1`. Auth: header `Authorization: Bearer <api_key>`. API key disimpan sebagai hash.
- Error: `application/problem+json` (RFC 9457) dengan field `type`, `title`, `status`, `detail`, `request_id`.
- Rate limit: header `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Retry-After`.
- Batasi ukuran body (mis. 10 KB).
- CORS eksplisit, bukan `*` default.

## Aturan domain (verifikasi sebelum implementasi, jangan asumsikan)

- NIK: 16 digit = 6 digit wilayah (PPKKCC) + 6 digit tanggal lahir DDMMYY + 4 digit urut.
  Untuk perempuan, hari lahir ditambah 40 (DD 41-71). Tangani tahun kabisat dan pivot abad
  (YY ambigu 1900/2000 -> kembalikan kandidat/`birth_year_ambiguous`, jangan menebak diam-diam).
- NPWP: format berubah (15 digit lama vs 16 digit baru). Cek regulasi DJP terbaru sebelum menulis aturan,
  dan tulis sumbernya di komentar kode.
- Nomor HP: operator dari prefix TIDAK andal (MNP). Jika ditampilkan, beri field `operator_hint` + catatan, bukan fakta.
- Data wilayah/plat: simpan sebagai file versi di `src/data/` dengan metadata `version` dan `source`.

## Urutan pengerjaan

1. Setup proyek (Hono, TS strict, Vitest, ESLint, Docker, CI).
2. `core/nik.ts` + test lengkap (edge case: 29 Feb, hari 41-71, tanggal mustahil, panjang salah, non-digit).
3. Route `POST /v1/nik/parse` + error handler + request-id.
4. Middleware API key + rate limit + metering.
5. phone -> plate -> npwp (masing-masing core + test + route).
6. Generate OpenAPI dari Zod, cocokkan dengan `openapi.yaml`, dokumentasi (Scalar).
7. Ekstrak `core/` jadi paket npm terpisah.

## Definition of done per endpoint

- Unit test untuk semua edge case, `pnpm test` hijau
- Typecheck & lint bersih
- Tercatat di OpenAPI, ada contoh request/response
- Dipastikan tidak ada payload yang ter-log

## Perintah

Package manager: pnpm 11 (dikunci via `packageManager`), Node 24 (`.nvmrc`).

```bash
pnpm install              # pasang dependensi
pnpm dev                  # dev server dengan watch (tsx), default http://localhost:3000
pnpm test                 # Vitest sekali jalan
pnpm test:watch           # Vitest mode watch
pnpm test:coverage        # coverage (v8)
pnpm lint                 # ESLint (typescript-eslint strictTypeChecked)
pnpm typecheck            # tsc --noEmit
pnpm build                # build paket idnkit lalu API ke dist/
pnpm build:package        # build paket idnkit saja (packages/idnkit/dist)
pnpm start                # jalankan dist/server.js (butuh DATABASE_URL)
pnpm openapi:generate     # tulis ulang openapi.yaml dari skema Zod (wajib setelah ubah skema route)

# Database (Postgres via docker-compose, port host 5434; salin .env.example -> .env)
pnpm db:up                # jalankan Postgres (juga membuat DB idnkit_test) dan Redis (port 6380)
pnpm db:generate          # generate Prisma client ke src/db/generated (tidak di-commit)
pnpm db:migrate           # buat/terapkan migrasi (dev)
pnpm db:deploy            # terapkan migrasi (CI/prod)

# API key (key mentah hanya dicetak sekali; DB menyimpan hash SHA-256)
pnpm key create <nama> [--rate-limit 60]
pnpm key list
pnpm key revoke <id>

# Full stack
docker compose up -d --build       # db + migrate + api di :3000
docker compose run --rm api node dist/cli/api-key.js create <nama>
```

Catatan setup:
- TypeScript dipin ke 6.0.x karena typescript-eslint 8.x belum mendukung TS 7.
- `esbuild` diizinkan menjalankan build script lewat `allowBuilds` di `pnpm-workspace.yaml` (dibutuhkan tsx/vitest).
- ESLint melarang paket `idnkit` mengimpor hono/prisma/`node:*`, dan melarang `console.log` (hanya `warn`/`error`).
- Paket `idnkit`: lisensi MIT, ESM + `.d.ts`, Node >= 22.12 (di bawahnya impor JSON memunculkan peringatan).
  Dipublikasikan: `@yusuf-dev/idnkit@0.1.1` (29 Nov 2026, lewat workflow + provenance SLSA; 0.1.0 dari lokal tanpa
  provenance). Trusted publisher npm terpasang (stage publish saja). Rilis: `packages/idnkit/RELEASING.md` (tag `idnkit-vX.Y.Z` → workflow
  `release-idnkit.yml` → `npm stage publish` → disetujui manual dengan 2FA). Cek paket:
  `pnpm --filter @yusuf-dev/idnkit lint:package` (publint + attw). `pnpm build` membangun paket dulu, baru API.
- Prisma 7 (generator `prisma-client` + `@prisma/adapter-pg`). Prisma 8 masih RC saat dipasang.
- Test integrasi Prisma (`tests/db/`) hanya jalan bila `TEST_DATABASE_URL` di-set; selain itu di-skip.
- Data wilayah NIK: `packages/idnkit/src/data/id-regions.json` (Kepmendagri 300.2.2-2430/2025, via cahyadsn/wilayah, MIT).
  Perbarui dengan `packages/idnkit/scripts/build-regions.ts` (cara pakai di header script), lalu sesuaikan test jumlah.
  Kode yang tidak ada di data → nama null, BUKAN format tidak valid (kode NIK = tempat terbit pertama).
- CORS: env `CORS_ORIGINS` (origin persis, dipisah koma). Kosong = tanpa CORS; `*`/`null` ditolak saat start.
  Dipasang sebelum auth agar preflight tidak 401; tanpa cookie (`credentials: false`).
- Rate limit fixed window per menit. `REDIS_URL` di-set → dibagi antar instance (Lua INCR + PEXPIRE relatif,
  key `idnkit:rl:<api_key_id>:<awal window>`); tidak di-set → in-memory per instance. Saat Redis gagal/lambat
  (>100 ms) request jatuh ke limiter in-memory (tidak ditolak, tidak lolos tanpa batas); log dibatasi 1x/10 detik.
  Test integrasi Redis (`tests/lib/redis-rate-limit.test.ts`) jalan bila `TEST_REDIS_URL` di-set.
- OpenAPI: skema Zod di `src/routes/` adalah sumber kebenaran; `openapi.yaml` hasil generate dan dicek test
  (`tests/openapi.test.ts`), termasuk contoh respons = respons nyata. Docs: `/docs` (Scalar, CDN di-pin) dan `/openapi.json`.
- Metering: agregat harian UTC per (api key, endpoint, kelas status 2xx/4xx/5xx), dicatat setelah auth
  dan sebelum rate limit (429 ikut tercatat sebagai 4xx). Pencatatan tidak ditunggu; gagal hanya di-log.
