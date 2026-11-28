import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { parseNik, REGION_DATA_VERSION, type NikParseResult } from "@yusuf-dev/idnkit";
import { requireJson, validationHook } from "../middleware/errors.js";
import { COMMON_ERROR_RESPONSES, okResponse } from "./shared.js";

const NikRequest = z
  .object({ nik: z.string().openapi({ examples: ["3171014501900001"] }) })
  .openapi("NikRequest");

const NikRegion = z.object({
  province_code: z.string(),
  regency_code: z.string(),
  district_code: z.string(),
  province_name: z.string().nullable(),
  regency_name: z.string().nullable(),
  district_name: z.string().nullable(),
}).openapi({
  description:
    "Kode = tempat NIK pertama kali diterbitkan. Nama menurut data Kepmendagri terkini; null jika kode " +
    "tidak ada lagi (mis. NIK lama dari wilayah yang sudah dimekarkan). Nama null tidak membuat format tidak valid.",
});

const NikResult = z
  .object({
    format_valid: z.boolean().openapi({ description: "Hanya format. Bukan bukti NIK terdaftar." }),
    reasons: z.array(z.string()).openapi({
      description: "Alasan jika format_valid=false (mis. invalid_length, invalid_birth_date)",
    }),
    region: NikRegion.optional(),
    birth_date: z.string().nullable(),
    birth_year_ambiguous: z
      .boolean()
      .openapi({ description: "true jika YY dapat berarti 19YY atau 20YY" }),
    birth_year_candidates: z.array(z.number().int()),
    gender: z.enum(["male", "female"]).nullable(),
    serial: z.string().optional(),
    data_version: z.string().openapi({ description: "Versi data wilayah yang dipakai untuk nama" }),
  })
  .openapi("NikResult", {
    example: {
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
    },
  });

export const parseNikRoute = createRoute({
  method: "post",
  path: "/nik/parse",
  operationId: "parseNik",
  summary: "Parse dan validasi struktur NIK",
  middleware: [requireJson] as const,
  request: {
    body: { required: true, content: { "application/json": { schema: NikRequest } } },
  },
  responses: {
    200: okResponse("Hasil parsing", NikResult),
    ...COMMON_ERROR_RESPONSES,
  },
});

export interface NikRouteDeps {
  now: () => Date;
}

export function nikRoutes({ now }: NikRouteDeps) {
  const router = new OpenAPIHono({ defaultHook: validationHook });

  router.openapi(parseNikRoute, (c) => {
    const { nik } = c.req.valid("json");
    return c.json(toResponse(parseNik(nik, { referenceDate: now() })), 200);
  });

  return router;
}

export function toResponse(r: NikParseResult): z.infer<typeof NikResult> {
  return {
    format_valid: r.formatValid,
    reasons: r.reasons,
    ...(r.region === null
      ? {}
      : {
          region: {
            province_code: r.region.provinceCode,
            regency_code: r.region.regencyCode,
            district_code: r.region.districtCode,
            province_name: r.region.provinceName,
            regency_name: r.region.regencyName,
            district_name: r.region.districtName,
          },
        }),
    birth_date: r.birthDate,
    birth_year_ambiguous: r.birthYearAmbiguous,
    birth_year_candidates: r.birthYearCandidates,
    gender: r.gender,
    ...(r.serial === null ? {} : { serial: r.serial }),
    data_version: REGION_DATA_VERSION,
  };
}
