import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { parsePlate, PLATE_DATA_VERSION, type PlateParseResult } from "@yusuf-dev/idnkit";
import { requireJson, validationHook } from "../middleware/errors.js";
import { COMMON_ERROR_RESPONSES, okResponse } from "./shared.js";

const PlateRequest = z
  .object({ plate: z.string().openapi({ examples: ["B 1234 ABC"] }) })
  .openapi("PlateRequest");

const PlateResult = z
  .object({
    format_valid: z.boolean().openapi({ description: "Hanya format. Bukan bukti kendaraan terdaftar." }),
    reasons: z.array(z.string()).openapi({
      description: "Alasan jika format_valid=false: invalid_format, special_plate_unsupported, unknown_region_code, invalid_number",
    }),
    region_code: z.string().nullable().openapi({ examples: ["B"] }),
    region_name: z.string().nullable().openapi({
      description: "Lingkup wilayah registrasi (bukan domisili pemilik) menurut Perpol 7/2021",
    }),
    province: z.string().nullable(),
    number: z.string().nullable(),
    suffix: z.string().nullable(),
    normalized: z.string().nullable().openapi({ examples: ["B 1234 ABC"] }),
    data_version: z.string(),
  })
  .openapi("PlateResult", {
    example: {
      format_valid: true,
      reasons: [],
      region_code: "B",
      region_name: "Jakarta, Kepulauan Seribu, Depok, Bekasi, Tangerang, Tangerang Selatan",
      province: "DKI Jakarta",
      number: "1234",
      suffix: "ABC",
      normalized: "B 1234 ABC",
      data_version: PLATE_DATA_VERSION,
    },
  });

export const parsePlateRoute = createRoute({
  method: "post",
  path: "/plate/parse",
  operationId: "parsePlate",
  summary: "Parse plat nomor kendaraan",
  middleware: [requireJson] as const,
  request: {
    body: { required: true, content: { "application/json": { schema: PlateRequest } } },
  },
  responses: {
    200: okResponse("Hasil parsing", PlateResult),
    ...COMMON_ERROR_RESPONSES,
  },
});

export function plateRoutes() {
  const router = new OpenAPIHono({ defaultHook: validationHook });

  router.openapi(parsePlateRoute, (c) => {
    const { plate } = c.req.valid("json");
    return c.json(toResponse(parsePlate(plate)), 200);
  });

  return router;
}

export function toResponse(r: PlateParseResult): z.infer<typeof PlateResult> {
  return {
    format_valid: r.formatValid,
    reasons: r.reasons,
    region_code: r.regionCode,
    region_name: r.regionName,
    province: r.province,
    number: r.number,
    suffix: r.suffix,
    normalized: r.normalized,
    data_version: PLATE_DATA_VERSION,
  };
}
