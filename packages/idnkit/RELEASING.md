# Merilis paket `idnkit`

Rilis berjalan dari GitHub Actions (`.github/workflows/release-idnkit.yml`) memakai npm trusted
publishing (OIDC, tanpa token npm di repo) dan **staged publishing**: workflow hanya menyiapkan versi,
lalu versi itu baru live setelah maintainer menyetujuinya dengan 2FA. CI yang disusupi tidak bisa
merilis sendiri.

## Persiapan (sekali saja)

1. **Repo GitHub `firmansyf/idnkit` publik.** Provenance npm hanya dibuat untuk repo publik.
   `repository.url` di `package.json` harus persis menunjuk repo ini.
2. **Akun npm dengan 2FA aktif**, dan nama `idnkit` masih tersedia (dicek 24 Nov 2026).
3. **Environment GitHub `npm`**: Settings → Environments → New environment → `npm`. Boleh ditambah
   aturan perlindungan (mis. hanya tag `idnkit-v*`).
4. **Trusted publisher di npmjs.com** (Package settings → Trusted publishing → GitHub Actions):
   - Organization/user: `firmansyf`, repository: `idnkit`
   - Workflow filename: `release-idnkit.yml` (persis, termasuk `.yml`)
   - Environment name: `npm`
   - Allowed actions: biarkan default (stage publish). Jangan izinkan `npm publish` langsung.

   Konfigurasi baru harus dipakai untuk publish sukses dalam **2 hari**, atau kedaluwarsa dan harus
   dibuat ulang.

### Publish pertama

Dokumentasi npm tidak menyatakan dengan jelas apakah trusted publisher bisa dipasang untuk nama paket
yang **belum pernah** dipublikasikan. Urutan yang disarankan:

1. Coba pasang trusted publisher (langkah 4) lebih dulu. Jika npm mengizinkan, lanjut ke
   [Setiap rilis](#setiap-rilis).
2. Jika npm meminta paketnya sudah ada, lakukan staged publish pertama **dari lokal** (npm CLI
   ≥ 11.15, login dengan `npm login`):

   ```sh
   cd packages/idnkit
   npm stage publish --access public   # npm membuat placeholder 0.0.0-stage untuk paket baru
   npm stage list idnkit
   npm stage approve <stage-id>        # butuh 2FA
   ```

   Versi pertama ini tidak punya provenance (dipublikasikan dari lokal). Setelah paket ada, pasang
   trusted publisher (langkah 4); rilis berikutnya lewat workflow dan punya provenance.

## Setiap rilis

1. Pastikan `main` hijau di CI (termasuk job `package` yang menguji Node 22.12, 22, dan 24).
2. Naikkan `version` di `packages/idnkit/package.json` (lihat kebijakan versi di bawah).
3. Di `CHANGELOG.md`, pindahkan isi `[Unreleased]` ke bagian baru `## [X.Y.Z] - YYYY-MM-DD`
   dan perbarui tautan perbandingan di bawah. Workflow menolak rilis tanpa entri bertanggal ini.
4. Cek lokal:

   ```sh
   pnpm exec vitest run packages/idnkit
   pnpm --filter idnkit lint:package
   ```

5. Commit, tag, push:

   ```sh
   git commit -am "release: idnkit vX.Y.Z"
   git tag idnkit-vX.Y.Z
   git push origin main idnkit-vX.Y.Z
   ```

6. Workflow memverifikasi (tag = versi, CHANGELOG, test, typecheck, publint, attw) lalu
   menjalankan `npm stage publish`.
7. **Setujui** di npmjs.com (tab Staged Packages) atau `npm stage approve <stage-id>` dengan 2FA.
8. Cek: `npm view idnkit@X.Y.Z` dan badge provenance di halaman paket.

## Kebijakan versi (SemVer, selama `0.x`)

| Perubahan | Versi |
|---|---|
| Perbaikan bug tanpa mengubah bentuk hasil | patch (`0.1.x`) |
| Field atau fungsi baru, kode alasan baru | minor (`0.x.0`) |
| Pembaruan data (wilayah, plat, prefix): hasil nama/`operatorHint` bisa berubah | minor |
| Perubahan tidak kompatibel (field dihapus/diganti nama, aturan validasi diperketat) | minor selama `0.x`, catat di bagian **Berubah** di CHANGELOG |

Setelah API stabil, rilis `1.0.0`; sejak itu perubahan tidak kompatibel = major.
