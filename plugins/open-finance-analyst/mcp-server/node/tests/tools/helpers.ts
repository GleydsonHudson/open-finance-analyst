import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { createFinanceServer, type FinanceServerDependencies } from "../../src/server.js";

export async function connectTools(overrides: Partial<FinanceServerDependencies> = {}) {
  const server = createFinanceServer({
    cachePath: "/tmp/open-finance-cache",
    config: { googleSheetsWriteEnabled: false },
    nodeVersion: "v20.11.1",
    pythonAvailable: () => false,
    ...overrides,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "finance-tools-test", version: "1.0.0" });
  await client.connect(clientTransport);
  return { client, server };
}

export function structured(result: Awaited<ReturnType<Client["callTool"]>>): Record<string, unknown> {
  return result.structuredContent as Record<string, unknown>;
}
