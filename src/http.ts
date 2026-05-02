import {
  NakoPayError,
  NakoPayConnectionError,
  NakoPayAuthenticationError,
  NakoPayRateLimitError,
  NakoPayIdempotencyError,
  type NakoPayErrorEnvelope,
} from "./errors.js";

export interface RequestOptions {
  idempotencyKey?: string;
  signal?: AbortSignal;
}

export interface ClientConfig {
  apiKey: string;
  baseUrl?: string;
  apiVersion?: string;
  /** Request timeout in milliseconds (default: 30000). */
  timeout?: number;
  /** Max retry attempts for retryable errors (default: 3). */
  maxRetries?: number;
  /** Custom fetch implementation (for testing or edge runtimes). */
  fetch?: typeof fetch;
  /** Extra default headers (e.g. for tracing). */
  defaultHeaders?: Record<string, string>;
}

const DEFAULT_BASE_URL = "https://api.nakopay.com/v1";
const DEFAULT_API_VERSION = "2025-04-20";
const DEFAULT_TIMEOUT = 30_000;
const DEFAULT_MAX_RETRIES = 3;

const SDK_VERSION = "0.2.0";

function randomId(prefix: string): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let out = prefix;
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Generate an idempotency key. Useful for pre-generating keys for retry tracking. */
export function generateIdempotencyKey(prefix = "idem"): string {
  return randomId(`${prefix}_`);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(new Error("aborted"));
      },
      { once: true },
    );
  });
}

export class HttpClient {
  private readonly cfg: Required<Omit<ClientConfig, "defaultHeaders" | "fetch">> & {
    defaultHeaders: Record<string, string>;
    fetch: typeof fetch;
  };

  constructor(cfg: ClientConfig) {
    if (!cfg.apiKey) throw new Error("NakoPay: apiKey is required");
    if (cfg.apiKey.startsWith("pk_")) {
      throw new Error(
        "NakoPay: a publishable key (pk_*) was passed to the server SDK. Use a secret key (sk_live_* or sk_test_*).",
      );
    }
    this.cfg = {
      apiKey: cfg.apiKey,
      baseUrl: (cfg.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, ""),
      apiVersion: cfg.apiVersion || DEFAULT_API_VERSION,
      timeout: cfg.timeout ?? DEFAULT_TIMEOUT,
      maxRetries: cfg.maxRetries ?? DEFAULT_MAX_RETRIES,
      fetch: cfg.fetch || globalThis.fetch,
      defaultHeaders: cfg.defaultHeaders || {},
    };
  }

  async request<T>(
    method: string,
    path: string,
    body?: unknown,
    opts: RequestOptions = {},
  ): Promise<T> {
    const url = path.startsWith("http") ? path : `${this.cfg.baseUrl}${path}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.cfg.apiKey}`,
      "X-NakoPay-Version": this.cfg.apiVersion,
      "User-Agent": `nakopay-node/${SDK_VERSION}`,
      Accept: "application/json",
      ...this.cfg.defaultHeaders,
    };

    let payload: BodyInit | undefined;
    if (body !== undefined && method !== "GET" && method !== "HEAD") {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }

    if (method !== "GET" && method !== "HEAD") {
      headers["Idempotency-Key"] = opts.idempotencyKey || randomId("idem_");
    }

    let lastErr: unknown;
    for (let attempt = 0; attempt <= this.cfg.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.cfg.timeout);
      const onUserAbort = () => controller.abort();
      opts.signal?.addEventListener("abort", onUserAbort, { once: true });

      try {
        const res = await this.cfg.fetch(url, {
          method,
          headers,
          body: payload,
          signal: controller.signal,
        });

        const text = await res.text();
        const json = text ? safeJson(text) : undefined;

        if (res.ok) return json as T;

        const env: NakoPayErrorEnvelope = (json as { error?: NakoPayErrorEnvelope })?.error || {
          code: `http_${res.status}`,
          message: text || res.statusText,
        };
        if (!env.request_id) env.request_id = res.headers.get("x-request-id") || undefined;

        // Throw specialized errors for specific status codes
        if (res.status === 401) {
          throw new NakoPayAuthenticationError(env);
        }
        if (res.status === 409 && env.code === "idempotency_collision") {
          throw new NakoPayIdempotencyError(env);
        }
        if (res.status === 429) {
          const retryAfterSec = parseRetryAfter(res.headers.get("retry-after"));
          if (attempt < this.cfg.maxRetries) {
            await sleep(retryAfterSec ? retryAfterSec * 1000 : backoffMs(attempt), opts.signal);
            continue;
          }
          throw new NakoPayRateLimitError(env, retryAfterSec);
        }

        // Retry on 5xx
        if (res.status >= 500 && attempt < this.cfg.maxRetries) {
          await sleep(backoffMs(attempt, res.headers.get("retry-after")), opts.signal);
          continue;
        }
        throw new NakoPayError(env, res.status);
      } catch (err) {
        lastErr = err;
        if (err instanceof NakoPayError) throw err;
        if (attempt < this.cfg.maxRetries) {
          await sleep(backoffMs(attempt), opts.signal);
          continue;
        }
        throw new NakoPayConnectionError(
          err instanceof Error ? err.message : "network error",
        );
      } finally {
        clearTimeout(timer);
        opts.signal?.removeEventListener("abort", onUserAbort);
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error("request failed");
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function parseRetryAfter(header?: string | null): number | undefined {
  if (!header) return undefined;
  const n = Number(header);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 30) : undefined;
}

function backoffMs(attempt: number, retryAfter?: string | null): number {
  if (retryAfter) {
    const n = Number(retryAfter);
    if (Number.isFinite(n) && n >= 0) return Math.min(n * 1000, 30_000);
  }
  // 250ms, 500ms, 1s, 2s ... with +/-25% jitter
  const base = Math.min(250 * 2 ** attempt, 8_000);
  const jitter = base * 0.25 * (Math.random() * 2 - 1);
  return Math.max(50, base + jitter);
}
