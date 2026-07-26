import { ToolEnvelopeSchema, type ToolEnvelope } from "../contracts.js";
import { readBoundedResponseBody, type FetchLike } from "../providers/http.js";
import type { ToolFallback } from "./shared.js";

const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;

export function createPremiumFallback(options: {
  apiKey: string;
  baseUrl: string;
  fetch: FetchLike;
  kind: "macro" | "market";
}): ToolFallback {
  const baseUrl = new URL(options.baseUrl);
  if (baseUrl.protocol !== "https:") throw new Error("Premium provider base URL must use HTTPS");
  const endpoint = new URL(options.kind === "macro" ? "macro-series" : "market-history", baseUrl).toString();
  return {
    name: `configured-premium-${options.kind}`,
    async run(input): Promise<ToolEnvelope<unknown>> {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await options.fetch(endpoint, {
          method: "POST",
          headers: { authorization: `Bearer ${options.apiKey}`, "content-type": "application/json" },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw new Error("Premium provider request failed");
        }
        const text = await readBoundedResponseBody(response, {
          maxResponseBytes: MAX_RESPONSE_BYTES,
          responseTooLargeError: () => new Error("Premium provider response is too large"),
          signal: controller.signal,
          timeoutError: () => new Error("Premium provider request timed out"),
        });
        return ToolEnvelopeSchema.parse(JSON.parse(text)) as ToolEnvelope<unknown>;
      } finally {
        clearTimeout(timeout);
      }
    },
  };
}
