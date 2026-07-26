import { afterEach, describe, expect, it } from "vitest";

import { PYTHON_SETUP_COMMAND } from "../../src/tools/market.js";
import { connectTools, structured } from "./helpers.js";

const connections: Array<Awaited<ReturnType<typeof connectTools>>> = [];
afterEach(async () => Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()]))));

const input = { symbol: "ABC", start: "2025-01-01", end: "2025-01-03", interval: "1d", missingDataPolicy: "reject", currency: "USD" };

describe("market tool", () => {
  it("returns an exact safe setup command when Python is unavailable", async () => {
    const connection = await connectTools({ pythonCall: async () => ({ id: "1", ok: false, error: { code: "PYTHON_UNAVAILABLE", message: "Python analytics worker is unavailable" } }) });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_market_history", arguments: input });
    const text = (result.content as Array<{ text?: string }>)[0]?.text ?? "";

    expect(result.isError).toBe(true);
    expect(JSON.parse(text)).toEqual({ code: "PYTHON_UNAVAILABLE", message: "Python analytics worker is unavailable", setupCommand: PYTHON_SETUP_COMMAND });
  });

  it("adds material-result provenance to successful normalized history", async () => {
    const connection = await connectTools({ pythonCall: async () => ({ id: "1", ok: true, result: { available: true, symbol: "ABC", observations: [{ timestamp: "2025-01-02T00:00:00Z", value: 10 }], conventions: { interval: "1d" } } }) });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_market_history", arguments: input });

    expect(structured(result)).toMatchObject({ quality: "estimated", currency: "USD", units: "close price", limitations: expect.any(Array), sources: [{ provider: "yfinance" }] });
  });

  it("uses a configured fallback when the market provider reports structured unavailability", async () => {
    const connection = await connectTools({
      pythonCall: async () => ({ id: "1", ok: true, result: { available: false, observations: [], error: { code: "MARKET_DATA_UNAVAILABLE" } } }),
      fallbacks: {
        market: {
          name: "configured-premium-market",
          run: async () => ({
            data: { available: true, observations: [{ timestamp: "2025-01-02T00:00:00Z", value: 11 }] },
            quality: "verified", retrievedAt: "2026-07-26T12:00:00.000Z",
            sources: [{ provider: "configured-premium-market", url: "https://premium.example/history", retrievedAt: "2026-07-26T12:00:00.000Z" }], warnings: [],
          }),
        },
      },
    });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_market_history", arguments: input });

    expect(structured(result).warnings).toContain("Used configured fallback configured-premium-market instead of yfinance");
  });
});
