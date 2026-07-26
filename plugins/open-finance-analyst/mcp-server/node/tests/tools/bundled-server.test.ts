import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterEach, describe, expect, it } from "vitest";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const bundle = resolve(dirname(fileURLToPath(import.meta.url)), "../../dist/index.js");
const connections: Array<{ client: Client; transport: StdioClientTransport }> = [];

async function connectBundle(environment: Record<string, string> = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [bundle],
    cwd: process.cwd(),
    env: { PATH: process.env.PATH ?? "", ...environment },
    stderr: "pipe",
  });
  const client = new Client({ name: "bundled-finance-test", version: "1.0.0" });
  await client.connect(transport);
  const connection = { client, transport };
  connections.push(connection);
  return connection;
}

afterEach(async () => {
  await Promise.all(connections.splice(0).map(({ client }) => client.close()));
});

describe("bundled finance stdio server", () => {
  it("reports configured runtime adapters and preserves current-interaction write confirmation", async () => {
    const { client } = await connectBundle({
      GOOGLE_SHEETS_INTERACTION_TOKEN: "interaction-current",
      GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN: "oauth-value",
      GOOGLE_SHEETS_WRITE_ENABLED: "true",
      PREMIUM_PROVIDER_API_KEY: "premium-value",
      PREMIUM_PROVIDER_BASE_URL: "https://provider.example/api/",
    });

    const status = await client.callTool({ name: "finance_source_status", arguments: {} });
    expect(status.structuredContent).toMatchObject({ googleSheets: true, premiumFallback: true });

    const write = await client.callTool({ name: "finance_write_sheet", arguments: {
      spreadsheetId: "sheet-id", range: "A1", portfolio: { baseCurrency: "EUR", positions: [] },
      writeApproved: true, interactionToken: "interaction-old",
    } });
    expect(write.isError).toBe(true);
    expect(JSON.parse((write.content as Array<{ text: string }>)[0]!.text)).toMatchObject({ code: "CURRENT_INTERACTION_REQUIRED" });
  });

  it("keeps worker health and analytics unavailability consistent when the plugin venv is absent", async () => {
    const { client } = await connectBundle();

    const health = await client.callTool({ name: "finance_health", arguments: {} });
    expect(health.structuredContent).toMatchObject({ pythonAvailable: false });

    const risk = await client.callTool({ name: "finance_risk_metrics", arguments: {
      prices: [100, 110, 120], confidence: 0.95, frequency: 252,
      returnConvention: "simple", missingDataPolicy: "reject",
    } });
    expect(JSON.parse((risk.content as Array<{ text: string }>)[0]!.text)).toMatchObject({ code: "PYTHON_UNAVAILABLE" });
  });
});
