import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterEach, describe, expect, it } from "vitest";

import { createFinanceServer } from "../src/server.js";

async function createTestClient(server: ReturnType<typeof createFinanceServer>) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);

  const client = new Client({ name: "open-finance-analyst-test", version: "1.0.0" });
  await client.connect(clientTransport);

  return { client, server };
}

const connections: Array<Awaited<ReturnType<typeof createTestClient>>> = [];

afterEach(async () => {
  await Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()])));
});

describe("finance MCP server", () => {
  it("lists finance_health", async () => {
    const connection = await createTestClient(
      createFinanceServer({
        cachePath: "/tmp/open-finance-cache",
        config: { googleSheetsWriteEnabled: false },
        nodeVersion: "v20.11.1",
        pythonAvailable: () => true,
      }),
    );
    connections.push(connection);

    const tools = await connection.client.listTools();

    expect(tools.tools.map((tool) => tool.name)).toContain("finance_health");
  });

  it("reports safe runtime health without provider secret values", async () => {
    const secret = "not-for-health-output";
    const connection = await createTestClient(
      createFinanceServer({
        cachePath: "/tmp/open-finance-cache",
        config: {
          fredApiKey: secret,
          googleApplicationCredentials: "/private/credentials.json",
          googleSheetsWriteEnabled: true,
          premiumProviderApiKey: secret,
          premiumProviderBaseUrl: "https://provider.example/api",
          secUserAgent: "Open Finance Analyst contact@example.test",
        },
        nodeVersion: "v20.11.1",
        pythonAvailable: () => true,
      }),
    );
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_health", arguments: {} });
    const content = result.content as Array<{ text?: string; type: string }>;
    const health = JSON.parse(content[0]?.type === "text" ? content[0].text ?? "{}" : "{}") as Record<
      string,
      unknown
    >;

    expect(health).toEqual({
      cachePath: "/tmp/open-finance-cache",
      nodeVersion: "v20.11.1",
      providers: { fred: true, google: true, premium: true, sec: true },
      pythonAvailable: true,
    });
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it("rejects unknown finance_health arguments", async () => {
    const connection = await createTestClient(createFinanceServer({
      cachePath: "/tmp/open-finance-cache",
      config: { googleSheetsWriteEnabled: false },
    }));
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_health", arguments: { unexpected: true } });

    expect(result.isError).toBe(true);
  });
});
