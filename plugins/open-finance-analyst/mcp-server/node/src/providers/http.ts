import { ProviderError, type ToolEnvelope } from "../contracts.js";
import { type z } from "zod";

export type FetchLike = typeof fetch;
export type ProviderCache = {
  get<T>(key: string): T | undefined | Promise<T | undefined>;
  set<T>(key: string, value: T, ttlMs: number): void | Promise<void>;
};

type HttpClientOptions = {
  clock?: () => number;
  fetch: FetchLike;
  headers?: HeadersInit;
  maxResponseBytes?: number;
  maxRetries?: number;
  minIntervalMs?: number;
  provider: string;
  sleep?: (milliseconds: number) => Promise<void>;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

type BoundedResponseBodyOptions = {
  maxResponseBytes: number;
  responseTooLargeError: () => Error;
  signal: AbortSignal;
  timeoutError: () => Error;
};

export async function readBoundedResponseBody(
  response: Response,
  { maxResponseBytes, responseTooLargeError, signal, timeoutError }: BoundedResponseBodyOptions,
): Promise<string> {
  if (response.body === null) return "";

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  let rejectOnAbort: ((reason: Error) => void) | undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectOnAbort = reject;
  });
  const onAbort = () => {
    rejectOnAbort?.(timeoutError());
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", onAbort, { once: true });

  if (signal.aborted) {
    signal.removeEventListener("abort", onAbort);
    try {
      await reader.cancel();
    } catch {
      // Cancellation failure must not mask the already-established timeout.
    } finally {
      reader.releaseLock();
    }
    throw timeoutError();
  }

  try {
    while (true) {
      const { done, value } = await Promise.race([reader.read(), aborted]);
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxResponseBytes) {
        const error = responseTooLargeError();
        try {
          await reader.cancel();
        } catch {
          // Cancellation failure must not replace the bounded-read error.
        }
        throw error;
      }
      chunks.push(value);
    }
  } finally {
    signal.removeEventListener("abort", onAbort);
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = Number(response.headers.get("retry-after"));
  if (Number.isFinite(retryAfter) && retryAfter >= 0) {
    return Math.min(retryAfter * 1_000, 2_000);
  }
  return Math.min(100 * 2 ** attempt, 2_000);
}

export class HttpClient {
  readonly #clock: () => number;
  readonly #fetch: FetchLike;
  readonly #headers: Headers;
  readonly #maxResponseBytes: number;
  readonly #maxRetries: number;
  readonly #minIntervalMs: number;
  readonly #provider: string;
  readonly #sleep: (milliseconds: number) => Promise<void>;
  readonly #timeoutMs: number;
  #nextRequestAt = 0;

  constructor({
    clock = Date.now,
    fetch,
    headers,
    maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES,
    maxRetries = 2,
    minIntervalMs = 0,
    provider,
    sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    timeoutMs = DEFAULT_TIMEOUT_MS,
  }: HttpClientOptions) {
    this.#clock = clock;
    this.#fetch = fetch;
    this.#headers = new Headers(headers);
    this.#maxResponseBytes = maxResponseBytes;
    this.#maxRetries = maxRetries;
    this.#minIntervalMs = minIntervalMs;
    this.#provider = provider;
    this.#sleep = sleep;
    this.#timeoutMs = timeoutMs;
  }

  async getJson<T = unknown>(url: string): Promise<T> {
    const text = await this.request(url);
    try {
      return JSON.parse(text) as T;
    } catch (cause) {
      throw new ProviderError({ provider: this.#provider, code: "invalid_response", retryable: false, cause });
    }
  }

  getText(url: string): Promise<string> {
    return this.request(url);
  }

  private async request(url: string): Promise<string> {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch (cause) {
      throw new ProviderError({ provider: this.#provider, code: "invalid_url", retryable: false, cause });
    }
    if (parsed.protocol !== "https:") {
      throw new ProviderError({ provider: this.#provider, code: "invalid_url", retryable: false });
    }

    for (let attempt = 0; attempt <= this.#maxRetries; attempt += 1) {
      await this.waitForRateLimit();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), this.#timeoutMs);
      let response: Response;
      try {
        response = await this.#fetch(parsed, { headers: this.#headers, signal: controller.signal });
      } catch (cause) {
        clearTimeout(timeout);
        const timedOut = controller.signal.aborted;
        throw new ProviderError({
          provider: this.#provider,
          code: timedOut ? "timeout" : "network_error",
          retryable: timedOut,
          cause,
        });
      }

      const retryableStatus = response.status === 429 || response.status >= 500;
      if (retryableStatus && attempt < this.#maxRetries) {
        clearTimeout(timeout);
        await response.body?.cancel();
        await this.#sleep(retryDelay(response, attempt));
        continue;
      }
      if (!response.ok) {
        clearTimeout(timeout);
        await response.body?.cancel();
        throw new ProviderError({
          provider: this.#provider,
          code: retryableStatus ? "upstream_unavailable" : "upstream_rejected",
          retryable: retryableStatus,
        });
      }

      const declaredLength = Number(response.headers.get("content-length"));
      if (Number.isFinite(declaredLength) && declaredLength > this.#maxResponseBytes) {
        clearTimeout(timeout);
        await response.body?.cancel();
        throw new ProviderError({ provider: this.#provider, code: "response_too_large", retryable: false });
      }

      try {
        return await readBoundedResponseBody(response, {
          maxResponseBytes: this.#maxResponseBytes,
          responseTooLargeError: () => new ProviderError({
            provider: this.#provider,
            code: "response_too_large",
            retryable: false,
          }),
          signal: controller.signal,
          timeoutError: () => new ProviderError({ provider: this.#provider, code: "timeout", retryable: true }),
        });
      } finally {
        clearTimeout(timeout);
      }
    }

    throw new ProviderError({ provider: this.#provider, code: "upstream_unavailable", retryable: true });
  }

  private async waitForRateLimit(): Promise<void> {
    const now = this.#clock();
    const scheduledAt = Math.max(now, this.#nextRequestAt);
    this.#nextRequestAt = scheduledAt + this.#minIntervalMs;
    if (scheduledAt > now) {
      await this.#sleep(scheduledAt - now);
    }
  }
}

export async function withCache<T>(
  cache: ProviderCache,
  key: string,
  ttlMs: number,
  load: () => Promise<ToolEnvelope<T>>,
): Promise<ToolEnvelope<T>> {
  const cached = await cache.get<ToolEnvelope<T>>(key);
  if (cached !== undefined) {
    return cached;
  }
  const value = await load();
  await cache.set(key, value, ttlMs);
  return value;
}

export function seriesQuality(observations: Array<{ value: number | null }>) {
  const partial = observations.some(({ value }) => value === null);
  return {
    quality: partial ? ("partial" as const) : ("verified" as const),
    warnings: partial ? ["Series contains missing observations"] : [],
  };
}

export function isoNow(): string {
  return new Date().toISOString();
}

export function parseProviderPayload<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  value: unknown,
  provider: string,
): z.infer<TSchema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ProviderError({ provider, code: "invalid_response", retryable: false, cause: result.error });
  }
  return result.data;
}
