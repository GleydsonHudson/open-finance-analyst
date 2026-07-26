import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { AppConfig } from "./config.js";
import { registerFinanceTools, type FinanceToolDependencies } from "./tools/registry.js";

export type FinanceServerDependencies = FinanceToolDependencies & {
  cachePath: string;
  config: Readonly<AppConfig>;
  nodeVersion?: string;
};

type FinanceHealth = {
  cachePath: string;
  nodeVersion: string;
  providers: {
    fred: boolean;
    google: boolean;
    premium: boolean;
    sec: boolean;
  };
  pythonAvailable: boolean;
};

function configuredProviders(config: Readonly<AppConfig>): FinanceHealth["providers"] {
  return {
    fred: Boolean(config.fredApiKey),
    google: Boolean(config.googleApplicationCredentials || config.googleSheetsOAuthAccessToken),
    premium: Boolean(config.premiumProviderApiKey),
    sec: Boolean(config.secUserAgent),
  };
}

export function createFinanceServer(dependencies: FinanceServerDependencies): McpServer {
  const server = new McpServer({ name: "open-finance-analyst", version: "0.1.0" });

  server.registerTool(
    "finance_health",
    {
      description: "Reports local runtime and provider configuration without exposing credentials.",
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true },
    },
    async () => {
      const health: FinanceHealth = {
        cachePath: dependencies.cachePath,
        nodeVersion: dependencies.nodeVersion ?? process.version,
        providers: configuredProviders(dependencies.config),
        pythonAvailable: (await dependencies.pythonAvailable?.()) ?? false,
      };

      return {
        content: [{ type: "text", text: JSON.stringify(health) }],
        structuredContent: health,
      };
    },
  );

  registerFinanceTools(server, dependencies);

  return server;
}
