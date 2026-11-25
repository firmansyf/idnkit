import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { parseNik, type NikParseResult } from "../core/nik.js";
import { PROBLEM_CONTENT_TYPE } from "../lib/errors.js";
import { requireJson, validationHook } from "../middleware/errors.js";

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
  })
  .openapi("NikResult");

const Problem = z
  .object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    detail: z.string().optional(),
    request_id: z.string(),
  })
  .openapi("Problem");

const problemResponse = (description: string) => ({
  description,
  content: { [PROBLEM_CONTENT_TYPE]: { schema: Problem } },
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
    200: { description: "Hasil parsing", content: { "application/json": { schema: NikResult } } },
    400: problemResponse("Body tidak valid"),
    413: problemResponse("Body melebihi batas ukuran"),
    415: problemResponse("Content-Type bukan application/json"),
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
            // Nama wilayah menunggu dataset berversi di src/data/.
            province_name: null,
            regency_name: null,
            district_name: null,
          },
        }),
    birth_date: r.birthDate,
    birth_year_ambiguous: r.birthYearAmbiguous,
    birth_year_candidates: r.birthYearCandidates,
    gender: r.gender,
    ...(r.serial === null ? {} : { serial: r.serial }),
  };
}
