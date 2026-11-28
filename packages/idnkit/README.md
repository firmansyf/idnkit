# idnkit

Validasi dan parsing **format** data Indonesia untuk form dan backend: NIK, nomor HP, plat nomor kendaraan, dan NPWP.

> **Penting:** idnkit hanya memeriksa format dan struktur. idnkit **tidak** memverifikasi bahwa
> sebuah NIK, NPWP, nomor HP, atau kendaraan terdaftar, dan tidak terhubung ke Dukcapil, DJP,
> maupun Polri. `formatValid: true` bukan bukti keabsahan resmi.

- Fungsi murni, tanpa I/O, tanpa jaringan.
- Data referensi (kode plat, prefix operator) disertakan, berversi, dan mencantumkan sumbernya.
- ESM + tipe TypeScript. Node.js ≥ 20.10.

```sh
npm install idnkit
```

## NIK

```ts
import { parseNik } from "idnkit";

parseNik("3171014501900001", { referenceDate: new Date() });
// {
//   formatValid: true, reasons: [],
//   region: { provinceCode: "31", regencyCode: "71", districtCode: "01" },
//   birthDate: "1990-01-05", birthYearAmbiguous: false, birthYearCandidates: [1990],
//   gender: "female", serial: "0001"
// }
```

- Tanggal lahir perempuan (+40) dan tahun kabisat ditangani.
- Tahun dua digit tidak ditebak: jika `19YY` dan `20YY` sama-sama mungkin, `birthYearAmbiguous`
  bernilai `true`, `birthDate` bernilai `null`, dan kedua kandidat dikembalikan.
- `referenceDate` wajib agar hasilnya deterministik (dipakai untuk menyingkirkan tanggal di masa depan).

## Nomor HP

```ts
import { normalizePhone } from "idnkit";

normalizePhone("0812-3456-7890");
// { formatValid: true, e164: "+6281234567890", national: "0812-3456-7890",
//   type: "mobile", operatorHint: "Telkomsel", reasons: [] }
```

Parsing memakai [libphonenumber-js](https://gitlab.com/catamphetamine/libphonenumber-js).
`operatorHint` hanya **perkiraan** dari alokasi prefix awal: nomor bisa pindah operator (MNP),
jadi jangan dipakai sebagai fakta. Lihat `OPERATOR_HINT_NOTE`.

## Plat nomor

```ts
import { parsePlate } from "idnkit";

parsePlate("b1234abc");
// { formatValid: true, regionCode: "B", province: "DKI Jakarta", number: "1234",
//   suffix: "ABC", normalized: "B 1234 ABC", regionName: "Jakarta, ...", reasons: [] }
```

Kode wilayah dari Lampiran Peraturan Kepolisian No. 7 Tahun 2021. NRKB khusus (RI, CD, CC, CH)
dikembalikan sebagai `special_plate_unsupported`.

## NPWP

```ts
import { validateNpwp } from "idnkit";

validateNpwp("01.234.567.8-901.000", { referenceDate: new Date() });
// { formatValid: true, format: "legacy_15", normalized: "01.234.567.8-901.000", npwp16Type: null, reasons: [] }
```

Mengikuti PMK 112/PMK.03/2022 jo. PMK 136/2023: NPWP 16 digit adalah NIK (orang pribadi penduduk)
atau `0` + NPWP 15 digit. Check digit tidak divalidasi (algoritmanya tidak dipublikasikan DJP), dan
NPWP 15 digit tidak dikonversi ke 16 digit (hasilnya tidak bisa dipastikan dari nomornya saja).

## Lisensi

MIT
