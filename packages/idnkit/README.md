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
  <img src="https://img.shields.io/badge/Node.js-%3E%3D22.12-brightgreen" alt="Node.js >= 22.12" />
  <img src="https://img.shields.io/badge/License-MIT-yellow" alt="License: MIT" />
</p>

---

Validasi dan parsing **format** data Indonesia untuk form dan backend: NIK, nomor HP, plat nomor kendaraan, dan NPWP.

> **Penting:** idnkit hanya memeriksa format dan struktur. idnkit **tidak** memverifikasi bahwa
> sebuah NIK, NPWP, nomor HP, atau kendaraan terdaftar, dan tidak terhubung ke Dukcapil, DJP,
> maupun Polri. `formatValid: true` bukan bukti keabsahan resmi.

- Fungsi murni, tanpa I/O, tanpa jaringan.
- Data referensi (kode plat, prefix operator) disertakan, berversi, dan mencantumkan sumbernya.
- ESM + tipe TypeScript. Node.js ≥ 22.12 (Node 20 sudah EOL; di Node < 22.12 impor data JSON memunculkan peringatan eksperimental).

```sh
npm install @yusuf-dev/idnkit
```

## NIK

```ts
import { parseNik } from "@yusuf-dev/idnkit";

parseNik("3171014501900001", { referenceDate: new Date() });
// {
//   formatValid: true, reasons: [],
//   region: {
//     provinceCode: "31", regencyCode: "71", districtCode: "01",
//     provinceName: "Daerah Khusus Ibukota Jakarta",
//     regencyName: "Kota Administrasi Jakarta Pusat", districtName: "Gambir"
//   },
//   birthDate: "1990-01-05", birthYearAmbiguous: false, birthYearCandidates: [1990],
//   gender: "female", serial: "0001"
// }
```

- Tanggal lahir perempuan (+40) dan tahun kabisat ditangani.
- Tahun dua digit tidak ditebak: jika `19YY` dan `20YY` sama-sama mungkin, `birthYearAmbiguous`
  bernilai `true`, `birthDate` bernilai `null`, dan kedua kandidat dikembalikan.
- `referenceDate` wajib agar hasilnya deterministik (dipakai untuk menyingkirkan tanggal di masa depan).
- Nama wilayah dari data Kepmendagri No. 300.2.2-2430 Tahun 2025 (38 provinsi, 514 kab/kota,
  7.285 kecamatan; lihat `REGION_DATA_VERSION`). Kode NIK adalah tempat NIK **pertama kali**
  diterbitkan, jadi NIK lama dari wilayah yang sudah dimekarkan bisa memakai kode yang kini tidak
  ada: namanya `null`, tetapi `formatValid` tidak terpengaruh.

## Nomor HP

```ts
import { normalizePhone } from "@yusuf-dev/idnkit";

normalizePhone("0812-3456-7890");
// { formatValid: true, e164: "+6281234567890", national: "0812-3456-7890",
//   type: "mobile", operatorHint: "Telkomsel", reasons: [] }
```

Parsing memakai [libphonenumber-js](https://gitlab.com/catamphetamine/libphonenumber-js).
`operatorHint` hanya **perkiraan** dari alokasi prefix awal: nomor bisa pindah operator (MNP),
jadi jangan dipakai sebagai fakta. Lihat `OPERATOR_HINT_NOTE`.

## Plat nomor

```ts
import { parsePlate } from "@yusuf-dev/idnkit";

parsePlate("b1234abc");
// { formatValid: true, regionCode: "B", province: "DKI Jakarta", number: "1234",
//   suffix: "ABC", normalized: "B 1234 ABC", regionName: "Jakarta, ...", reasons: [] }
```

Kode wilayah dari Lampiran Peraturan Kepolisian No. 7 Tahun 2021. NRKB khusus (RI, CD, CC, CH)
dikembalikan sebagai `special_plate_unsupported`.

## NPWP

```ts
import { validateNpwp } from "@yusuf-dev/idnkit";

validateNpwp("01.234.567.8-901.000", { referenceDate: new Date() });
// { formatValid: true, format: "legacy_15", normalized: "01.234.567.8-901.000", npwp16Type: null, reasons: [] }
```

Mengikuti PMK 112/PMK.03/2022 jo. PMK 136/2023: NPWP 16 digit adalah NIK (orang pribadi penduduk)
atau `0` + NPWP 15 digit. Check digit tidak divalidasi (algoritmanya tidak dipublikasikan DJP), dan
NPWP 15 digit tidak dikonversi ke 16 digit (hasilnya tidak bisa dipastikan dari nomornya saja).

## <img src="./assets/icon.svg" alt="YF Labs" width="22" height="22" style="vertical-align: -3px;" /> About YF Labs

idnkit is engineered under **YF Labs** (Research & Developer Tooling) by Yusuf Firmansyah, focused on crafting modern, high-performance developer tools with exceptional developer experience.

## Lisensi

MIT License

Copyright (c) 2026 Yusuf Firmansyah

Lihat `LICENSE` untuk teks lengkap, dan `THIRD_PARTY_NOTICES.md` untuk lisensi data pihak ketiga.
