import { timingSafeEqual } from "node:crypto";

import type { AppConfig } from "./config.js";
import { GoogleSheetsPortfolio } from "./portfolio/google-sheets.js";
import { PythonAnalyticsClient } from "./python-client.js";
import type { FinanceToolDependencies } from "./tools/registry.js";
import { createPremiumFallback } from "./tools/premium.js";

type RuntimeOptions = {
  fetch?: typeof globalThis.fetch;
  workspaceRoot?: string;
};

function currentTokenVerifier(expected: string | undefined): (candidate: string) => boolean {
  return (candidate) => {
    if (expected === undefined) return false;
    const left = Buffer.from(candidate);
    const right = Buffer.from(expected);
    return left.byteLength === right.byteLength && timingSafeEqual(left, right);
  };
}

async function callPython(method: string, params: Record<string, unknown>) {
  const client = new PythonAnalyticsClient();
  try {
    return await client.call(method, params);
  } finally {
    await client.close();
  }
}

export function createRuntimeDependencies(
  config: Readonly<AppConfig>,
  options: RuntimeOptions = {},
): Pick<FinanceToolDependencies, "fallbacks" | "fetch" | "pythonAvailable" | "pythonCall" | "sheets" | "workspaceRoot"> {
  const fetcher = options.fetch ?? globalThis.fetch;
  const premiumConfigured = Boolean(config.premiumProviderApiKey && config.premiumProviderBaseUrl);
  const fallbacks = premiumConfigured ? {
    macro: createPremiumFallback({ apiKey: config.premiumProviderApiKey!, baseUrl: config.premiumProviderBaseUrl!, fetch: fetcher, kind: "macro" }),
    market: createPremiumFallback({ apiKey: config.premiumProviderApiKey!, baseUrl: config.premiumProviderBaseUrl!, fetch: fetcher, kind: "market" }),
  } : undefined;
  const sheets = config.googleSheetsOAuthAccessToken ? new GoogleSheetsPortfolio({
    auth: { kind: "oauth", accessToken: config.googleSheetsOAuthAccessToken },
    config,
    fetch: fetcher,
    isCurrentInteractionToken: currentTokenVerifier(config.googleSheetsInteractionToken),
  }) : undefined;
  const pythonAvailable = async () => {
    const response = await callPython("health", {});
    return response.ok && response.result !== null && typeof response.result === "object" && "python" in response.result && response.result.python === true;
  };
  return {
    fallbacks,
    fetch: fetcher,
    pythonAvailable,
    pythonCall: callPython,
    sheets,
    workspaceRoot: options.workspaceRoot ?? process.cwd(),
  };
}
