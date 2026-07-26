import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";

import { loadConfig } from "../src/config.js";
import { createRuntimeDependencies } from "../src/runtime.js";
import { createFinanceServer } from "../src/server.js";

const connections: Array<{ client: Client; server: ReturnType<typeof createFinanceServer> }> = [];

async function connectRuntime(config: ReturnType<typeof loadConfig>, fetch: typeof globalThis.fetch) {
  const server = createFinanceServer({
    cachePath: "/tmp/open-finance-runtime-cache",
    config,
    ...createRuntimeDependencies(config, { fetch, workspaceRoot: "/tmp" }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "runtime-test", version: "1.0.0" });
  await client.connect(clientTransport);
  const connection = { client, server };
  connections.push(connection);
  return connection;
}

afterEach(async () => {
  await Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()])));
});

describe("configured runtime dependencies", () => {
  it("makes a configured premium macro fallback reachable without exposing its credential", async () => {
    const credential = "premium-runtime-value";
    const fetcher: typeof fetch = async (_input, init) => new Response(JSON.stringify({
      data: { observations: [{ date: "2025", value: 1, unit: "index" }] },
      quality: "verified",
      retrievedAt: "2026-07-26T12:00:00.000Z",
      sources: [{ provider: "runtime-premium", url: "https://provider.example/source", retrievedAt: "2026-07-26T12:00:00.000Z" }],
      warnings: [],
      receivedAuthorization: new Headers(init?.headers).has("authorization"),
    }), { status: 200 });
    const config = loadConfig({
      GOOGLE_SHEETS_WRITE_ENABLED: "false",
      PREMIUM_PROVIDER_API_KEY: credential,
      PREMIUM_PROVIDER_BASE_URL: "https://provider.example/api/",
    });
    const { client } = await connectRuntime(config, fetcher);

    const result = await client.callTool({ name: "finance_macro_series", arguments: { source: "fred", seriesId: "DGS10" } });

    expect(result.structuredContent).toMatchObject({ sources: [{ provider: "runtime-premium" }] });
    expect(JSON.stringify(result)).not.toContain(credential);
  });

  it("makes configured OAuth Sheets writes reachable only with the current interaction token", async () => {
    const fetcher: typeof fetch = async () => new Response(JSON.stringify({ updatedRows: 1 }), { status: 200 });
    const config = loadConfig({
      GOOGLE_SHEETS_INTERACTION_TOKEN: "interaction-current",
      GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN: "oauth-runtime-value",
      GOOGLE_SHEETS_WRITE_ENABLED: "true",
    });
    const { client } = await connectRuntime(config, fetcher);

    const result = await client.callTool({ name: "finance_write_sheet", arguments: {
      spreadsheetId: "sheet-id", range: "A1", portfolio: { baseCurrency: "EUR", positions: [] },
      writeApproved: true, interactionToken: "interaction-current",
    } });

    expect(result.structuredContent).toMatchObject({ data: { updatedRows: 1 } });
  });
});
