import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";

import { createFinanceServer } from "../../src/server.js";

const PUBLIC_TOOL_NAMES = [
  "finance_bond_analysis",
  "finance_company_facts",
  "finance_filings",
  "finance_health",
  "finance_import_portfolio",
  "finance_macro_series",
  "finance_market_history",
  "finance_portfolio_analysis",
  "finance_read_sheet",
  "finance_risk_metrics",
  "finance_source_status",
  "finance_write_sheet",
] as const;

async function connect() {
  const server = createFinanceServer({
    cachePath: "/tmp/open-finance-cache",
    config: { googleSheetsWriteEnabled: false },
    nodeVersion: "v20.11.1",
    pythonAvailable: () => false,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "tool-registry-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return { client, server };
}

const connections: Array<Awaited<ReturnType<typeof connect>>> = [];

afterEach(async () => {
  await Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()])));
});

describe("public finance tool registry", () => {
  it("exposes exactly the documented public tool names", async () => {
    const connection = await connect();
    connections.push(connection);

    const tools = await connection.client.listTools();

    expect(tools.tools.map(({ name }) => name).sort()).toEqual(PUBLIC_TOOL_NAMES);
  });

  it("publishes strict object schemas with visible macro and bond discriminators", async () => {
    const connection = await connect();
    connections.push(connection);
    const tools = await connection.client.listTools();
    const macro = tools.tools.find(({ name }) => name === "finance_macro_series")?.inputSchema as Record<string, unknown>;
    const bond = tools.tools.find(({ name }) => name === "finance_bond_analysis")?.inputSchema as Record<string, unknown>;

    expect(macro).toMatchObject({
      type: "object",
      additionalProperties: false,
      required: ["source"],
      properties: {
        source: { enum: ["fred", "world-bank", "brazil-bcb"] },
        seriesId: {}, indicator: {}, country: {}, unit: {},
      },
    });
    expect(bond).toMatchObject({
      type: "object",
      additionalProperties: false,
      required: ["operation"],
      properties: {
        operation: { enum: ["source", "cashflows", "price", "yield", "duration", "convexity"] },
        source: {}, cashflows: {}, times: {}, annualYield: {}, price: {},
      },
    });
  });
});
