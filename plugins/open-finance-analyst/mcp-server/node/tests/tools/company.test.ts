import { afterEach, describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { fixtureFetch } from "../providers/fixture-fetch.js";
import { connectTools, structured } from "./helpers.js";

const connections: Array<Awaited<ReturnType<typeof connectTools>>> = [];
afterEach(async () => Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()]))));

describe("company tools", () => {
  it("returns SEC facts with provenance, timestamp, quality, units, currency, and limitations", async () => {
    const connection = await connectTools({
      cache: new MemoryCache(),
      config: { googleSheetsWriteEnabled: false, secUserAgent: "OpenFinance contact@example.test" },
      fetch: fixtureFetch({ companyfacts: "sec-companyfacts.json" }),
    });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_company_facts", arguments: { cik: "320193" } });

    expect(result.isError).not.toBe(true);
    expect(structured(result)).toMatchObject({
      quality: "verified",
      units: "reported per SEC XBRL fact",
      currency: "reported per SEC XBRL fact",
      limitations: expect.any(Array),
      retrievedAt: expect.any(String),
      sources: [{ provider: "sec", url: expect.stringContaining("CIK0000320193.json") }],
    });
  });

  it("rejects coercion and unknown fields at the MCP boundary", async () => {
    const connection = await connectTools();
    connections.push(connection);

    const result = await connection.client.callTool({
      name: "finance_company_facts",
      arguments: { cik: 320193, secret: "unexpected" },
    });

    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).toMatch(/expected string|invalid arguments/i);
  });
});
