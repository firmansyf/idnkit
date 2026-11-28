/**
 * Log terstruktur dengan daftar field yang DIBATASI tipe. Sengaja tidak ada field bebas
 * (message, body, query, dsb.) agar payload tidak mungkin ikut ter-log.
 * Field yang diizinkan (CLAUDE.md): request_id, endpoint, status, latency, api_key_id.
 */
export type LogEntry =
  | {
      event: "request";
      request_id: string;
      method: string;
      /** Pola route (mis. "/v1/nik/parse"), bukan URL mentah — URL bisa memuat query string. */
      endpoint: string;
      status: number;
      latency_ms: number;
      api_key_id?: string;
    }
  | {
      event: "unhandled_error";
      request_id: string;
      endpoint: string;
      /** Hanya nama kelas error. Pesan/stack bisa memuat data input, jadi tidak dicatat. */
      error_name: string;
    }
  | {
      /** Gagal mencatat pemakaian; request tetap dilayani. */
      event: "metering_failed";
      request_id: string;
      api_key_id: string;
      error_name: string;
    }
  | {
      /** Redis tidak bisa dipakai; rate limit sementara per instance (in-memory). Dibatasi frekuensinya. */
      event: "rate_limit_degraded";
      error_name: string;
    }
  | {
      event: "redis_connection";
      state: "ready" | "error" | "reconnecting";
      error_name?: string;
    };

export type LogFn = (entry: LogEntry) => void;

export const stdoutLog: LogFn = (entry) => {
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), ...entry })}\n`);
};
