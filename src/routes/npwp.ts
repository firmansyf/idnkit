import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { validateNpwp, type NpwpValidateResult } from "@yusuf-dev/idnkit";
import { requireJson, validationHook } from "../middleware/errors.js";
import { COMMON_ERROR_RESPONSES, okResponse } from "./shared.js";

const NpwpRequest = z
  .object({ npwp: z.string().openapi({ examples: ["01.234.567.8-901.000"] }) })
  .openapi("NpwpRequest");

const NpwpResult = z
  .object({
    format_valid: z.boolean().openapi({ description: "Hanya format. Bukan bukti NPWP terdaftar atau aktif." }),
    reasons: z.array(z.string()).openapi({
      description:
        "Alasan jika format_valid=false: invalid_characters, invalid_length, nitku_not_supported, placeholder_number, invalid_nik",
    }),
    format: z.enum(["legacy_15", "new_16"]).nullable(),
    normalized: z.string().nullable().openapi({
      description: "legacy_15: pola 99.999.999.9-999.999; new_16: 16 digit tanpa pemisah",
    }),
    npwp16_type: z.enum(["nik", "prefixed_legacy"]).nullable().openapi({
      description: "Untuk new_16 (PMK 112/2022): NIK orang pribadi penduduk, atau '0' + NPWP 15 digit",
    }),
  })
  .openapi("NpwpResult", {
    example: {
      format_valid: true,
      reasons: [],
      format: "legacy_15",
      normalized: "01.234.567.8-901.000",
      npwp16_type: null,
    },
  });

export const validateNpwpRoute = createRoute({
  method: "post",
  path: "/npwp/validate",
  operationId: "validateNpwp",
  summary: "Validasi format NPWP",
  middleware: [requireJson] as const,
  request: {
    body: { required: true, content: { "application/json": { schema: NpwpRequest } } },
  },
  responses: {
    200: okResponse("Hasil validasi", NpwpResult),
    ...COMMON_ERROR_RESPONSES,
  },
});

export interface NpwpRouteDeps {
  now: () => Date;
}

export function npwpRoutes({ now }: NpwpRouteDeps) {
  const router = new OpenAPIHono({ defaultHook: validationHook });

  router.openapi(validateNpwpRoute, (c) => {
    const { npwp } = c.req.valid("json");
    return c.json(toResponse(validateNpwp(npwp, { referenceDate: now() })), 200);
  });

  return router;
}

export function toResponse(r: NpwpValidateResult): z.infer<typeof NpwpResult> {
  return {
    format_valid: r.formatValid,
    reasons: r.reasons,
    format: r.format,
    normalized: r.normalized,
    npwp16_type: r.npwp16Type,
  };
}
