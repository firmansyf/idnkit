import { expect } from "vitest";
import { createApp, type AppDeps } from "../../src/app.js";
import {
  generateApiKey,
  type ApiKeyRecord,
  type ApiKeyStore,
  type UsageEvent,
  type UsageStore,
} from "../../src/lib/api-keys.js";
import type { LogEntry } from "../../src/lib/logger.js";

export function memoryApiKeyStore() {
  const byHash = new Map<string, ApiKeyRecord>();
  const store: ApiKeyStore = {
    findByHash: (hash) => Promise.resolve(byHash.get(hash) ?? null),
  };
  const add = (opts: { id?: string; rateLimitPerMinute?: number; revoked?: boolean } = {}) => {
    const { key, hash } = generateApiKey();
    const record: ApiKeyRecord = {
      id: opts.id ?? crypto.randomUUID(),
      rateLimitPerMinute: opts.rateLimitPerMinute ?? 60,
      revoked: opts.revoked ?? false,
    };
    byHash.set(hash, record);
    return { key, record };
  };
  return { store, add };
}

export function memoryUsageStore() {
  const events: UsageEvent[] = [];
  const store: UsageStore = {
    increment: (e) => {
      events.push(e);
      return Promise.resolve();
    },
  };
  return { store, events };
}

export const TEST_NOW = new Date("2026-11-26T00:00:00Z");

/** App dengan store in-memory dan satu API key aktif. */
export function setupApp(opts: Partial<AppDeps> & { rateLimitPerMinute?: number } = {}) {
  const { rateLimitPerMinute, ...overrides } = opts;
  const logs: LogEntry[] = [];
  const keys = memoryApiKeyStore();
  const usage = memoryUsageStore();
  const { key, record } = keys.add(rateLimitPerMinute === undefined ? {} : { rateLimitPerMinute });

  const app = createApp({
    apiKeys: keys.store,
    usage: usage.store,
    now: () => TEST_NOW,
    log: (e) => logs.push(e),
    ...overrides,
  });

  const auth = { Authorization: `Bearer ${key}` };
  const post = (path: string, body: string, headers: Record<string, string> = {}) =>
    app.request(path, {
      method: "POST",
      body,
      headers: { "Content-Type": "application/json", ...auth, ...headers },
    });

  return { app, logs, keys, usage, key, apiKey: record, auth, post };
}

export async function expectProblem(res: Response, status: number, type: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("Content-Type")).toMatch(/^application\/problem\+json/);
  const body = (await res.json()) as Record<string, unknown>;
  expect(body).toMatchObject({ type, status });
  expect(typeof body.title).toBe("string");
  expect(body.request_id).toBe(res.headers.get("X-Request-Id"));
  return body;
}
