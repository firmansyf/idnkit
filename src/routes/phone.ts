import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { normalizePhone, OPERATOR_HINT_NOTE, type PhoneNormalizeResult } from "@yusuf-dev/idnkit";
import { requireJson, validationHook } from "../middleware/errors.js";
import { COMMON_ERROR_RESPONSES, okResponse } from "./shared.js";

const PhoneRequest = z
  .object({ phone: z.string().openapi({ examples: ["0812-3456-7890"] }) })
  .openapi("PhoneRequest");

const PhoneResult = z
  .object({
    format_valid: z.boolean().openapi({ description: "Hanya format. Bukan bukti nomor aktif atau terdaftar." }),
    reasons: z.array(z.string()).openapi({
      description: "Alasan jika format_valid=false: not_a_phone_number, not_indonesian, invalid_number, has_extension",
    }),
    e164: z.string().nullable().openapi({ examples: ["+6281234567890"] }),
    national: z.string().nullable().openapi({ examples: ["0812-3456-7890"] }),
    type: z.enum(["mobile", "fixed_line", "unknown"]).nullable(),
    operator_hint: z.string().nullable().openapi({
      description: "Perkiraan dari prefix. TIDAK andal karena nomor bisa pindah operator (MNP).",
    }),
    operator_hint_note: z.string().optional().openapi({
      description: "Peringatan yang menyertai operator_hint; ada hanya jika operator_hint tidak null.",
    }),
  })
  .openapi("PhoneResult", {
    example: {
      format_valid: true,
      reasons: [],
      e164: "+6281234567890",
      national: "0812-3456-7890",
      type: "mobile",
      operator_hint: "Telkomsel",
      operator_hint_note: OPERATOR_HINT_NOTE,
    },
  });

export const normalizePhoneRoute = createRoute({
  method: "post",
  path: "/phone/normalize",
  operationId: "normalizePhone",
  summary: "Normalisasi nomor HP Indonesia ke E.164",
  middleware: [requireJson] as const,
  request: {
    body: { required: true, content: { "application/json": { schema: PhoneRequest } } },
  },
  responses: {
    200: okResponse("Hasil normalisasi", PhoneResult),
    ...COMMON_ERROR_RESPONSES,
  },
});

export function phoneRoutes() {
  const router = new OpenAPIHono({ defaultHook: validationHook });

  router.openapi(normalizePhoneRoute, (c) => {
    const { phone } = c.req.valid("json");
    return c.json(toResponse(normalizePhone(phone)), 200);
  });

  return router;
}

export function toResponse(r: PhoneNormalizeResult): z.infer<typeof PhoneResult> {
  return {
    format_valid: r.formatValid,
    reasons: r.reasons,
    e164: r.e164,
    national: r.national,
    type: r.type,
    operator_hint: r.operatorHint,
    ...(r.operatorHint === null ? {} : { operator_hint_note: OPERATOR_HINT_NOTE }),
  };
}
