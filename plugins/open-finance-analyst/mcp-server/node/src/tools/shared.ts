import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

import type { DataQuality, SourceRef, ToolEnvelope } from "../contracts.js";
import type { PythonAnalyticsResponse } from "../python-client.js";

export type PythonCall = (method: string, params: Record<string, unknown>) => Promise<PythonAnalyticsResponse>;
export type ToolFallback = {
  name: string;
  run: (input: Record<string, unknown>) => Promise<ToolEnvelope<unknown>>;
};

export type MaterialMetadata = {
  currency: string | null;
  limitations: string[];
  units: string;
};

export function materialResult<T>(
  envelope: ToolEnvelope<T>,
  metadata: MaterialMetadata,
  extraWarnings: string[] = [],
): CallToolResult {
  const warnings = [...envelope.warnings, ...extraWarnings];
  const value = {
    ...envelope,
    asOf: envelope.sources.find(({ asOf }) => asOf !== undefined)?.asOf ?? envelope.retrievedAt,
    warnings,
    units: metadata.units,
    currency: metadata.currency,
    limitations: [...metadata.limitations, ...warnings],
  };
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    structuredContent: value,
  };
}

export function localMaterialResult<T>(options: {
  data: T;
  provider: string;
  url: string;
  quality?: DataQuality;
  retrievedAt?: string;
  warnings?: string[];
  metadata: MaterialMetadata;
}): CallToolResult {
  const retrievedAt = options.retrievedAt ?? new Date().toISOString();
  const sources: SourceRef[] = [{ provider: options.provider, url: options.url, retrievedAt }];
  return materialResult({
    data: options.data,
    quality: options.quality ?? "estimated",
    sources,
    retrievedAt,
    warnings: options.warnings ?? [],
  }, options.metadata);
}

export function toolError(code: string, message: string, setupCommand?: string): CallToolResult {
  const error = { code, message, ...(setupCommand === undefined ? {} : { setupCommand }) };
  return { content: [{ type: "text", text: JSON.stringify(error) }], isError: true };
}

export function safeToolError(error: unknown): CallToolResult {
  if (error instanceof Error) {
    const sheetGateCodes: Record<string, string> = {
      "Google Sheets write approval is required": "SHEETS_WRITE_APPROVAL_REQUIRED",
      "Google Sheets writes are disabled": "SHEETS_WRITES_DISABLED",
      "Google Sheets writes require OAuth": "SHEETS_OAUTH_REQUIRED",
      "Current interaction confirmation is required": "CURRENT_INTERACTION_REQUIRED",
    };
    const code = sheetGateCodes[error.message];
    if (code) return toolError(code, error.message);
  }
  if (error !== null && typeof error === "object" && "code" in error && typeof error.code === "string") {
    return toolError(error.code.toUpperCase(), "Financial data provider request failed");
  }
  return toolError("INVALID_INPUT", "The finance tool request could not be completed");
}

export function pythonError(response: Extract<PythonAnalyticsResponse, { ok: false }>, setupCommand: string): CallToolResult {
  return toolError(
    response.error.code,
    response.error.message,
    response.error.code === "PYTHON_UNAVAILABLE" ? setupCommand : undefined,
  );
}
