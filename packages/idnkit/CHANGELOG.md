# Changelog

Semua perubahan penting pada paket `@yusuf-dev/idnkit` dicatat di sini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), versi mengikuti [Semantic Versioning](https://semver.org/lang/id/).

Selama versi masih `0.x`, perubahan yang tidak kompatibel bisa terjadi di rilis minor.

## [Unreleased]

## [0.1.2] - 2026-11-29

Tidak ada perubahan kode maupun data.

### Diubah

- Metadata paket: `homepage` menunjuk ke https://yflabstudio.com/docs/products/idnkit.

## [0.1.1] - 2026-11-29

Rilis pertama yang dipublikasikan dari GitHub Actions (trusted publishing) dengan provenance npm.
Tidak ada perubahan kode maupun data.

### Diubah

- README: badge versi npm.

## [0.1.0] - 2026-11-29

Rilis pertama.

### Ditambahkan

- `parseNik`: struktur NIK 16 digit (wilayah, tanggal lahir, jenis kelamin, nomor urut), tahun kabisat,
  tahun dua digit yang ambigu (`birthYearAmbiguous` + kandidat), dan nama wilayah dari
  Kepmendagri No. 300.2.2-2430 Tahun 2025 (`REGION_DATA_VERSION`).
- `normalizePhone`: normalisasi nomor telepon Indonesia ke E.164 (libphonenumber-js), tipe nomor,
  dan `operatorHint` sebagai perkiraan (bukan fakta, karena MNP).
- `parsePlate`: plat nomor sesuai Lampiran Perpol No. 7 Tahun 2021 (57 kode wilayah).
- `validateNpwp`: format NPWP 15 digit dan 16 digit sesuai PMK 112/PMK.03/2022 jo. PMK 136/2023.
- Data referensi berversi dengan sumber di `dist/data/`.

[Unreleased]: https://github.com/firmansyf/idnkit/compare/idnkit-v0.1.2...HEAD
[0.1.2]: https://github.com/firmansyf/idnkit/compare/idnkit-v0.1.1...idnkit-v0.1.2
[0.1.1]: https://github.com/firmansyf/idnkit/compare/idnkit-v0.1.0...idnkit-v0.1.1
[0.1.0]: https://github.com/firmansyf/idnkit/releases/tag/idnkit-v0.1.0
