import { afterEach, describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { fixtureFetch } from "../providers/fixture-fetch.js";
import { connectTools, structured } from "./helpers.js";

const connections: Array<Awaited<ReturnType<typeof connectTools>>> = [];
afterEach(async () => Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()]))));

describe("macro tools", () => {
  it("routes a strict source-specific request to the official provider", async () => {
    const connection = await connectTools({
      cache: new MemoryCache(),
      fetch: fixtureFetch({ indicator: "world-bank-series.json" }),
    });
    connections.push(connection);

    const result = await connection.client.callTool({
      name: "finance_macro_series",
      arguments: { source: "world-bank", indicator: "NY.GDP.MKTP.CD", country: "BR" },
    });

    expect(structured(result)).toMatchObject({
      quality: expect.stringMatching(/verified|partial/),
      units: "NY.GDP.MKTP.CD",
      currency: null,
      limitations: expect.any(Array),
      sources: [{ provider: "world-bank" }],
    });
  });

  it("uses only an explicitly configured fallback and names the substitution", async () => {
    const connection = await connectTools({
      fallbacks: {
        macro: {
          name: "configured-premium-macro",
          run: async () => ({
            data: { observations: [{ date: "2025", value: 1, unit: "index" }] },
            quality: "verified",
            retrievedAt: "2026-07-26T12:00:00.000Z",
            sources: [{ provider: "configured-premium-macro", url: "https://premium.example/series", retrievedAt: "2026-07-26T12:00:00.000Z" }],
            warnings: [],
          }),
        },
      },
    });
    connections.push(connection);

    const result = await connection.client.callTool({
      name: "finance_macro_series",
      arguments: { source: "fred", seriesId: "DGS10" },
    });

    expect(structured(result).warnings).toContain("Used configured fallback configured-premium-macro instead of fred");
  });
});
