import { afterEach, describe, expect, it } from "vitest";

import { connectTools, structured } from "./helpers.js";

const connections: Array<Awaited<ReturnType<typeof connectTools>>> = [];
afterEach(async () => Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()]))));

describe("fixed-income tool", () => {
  it("returns calculated bond output with explicit units, currency, limitations, and provenance", async () => {
    const connection = await connectTools({ pythonCall: async () => ({ id: "1", ok: true, result: { value: 95.238095, conventions: { frequency: 1, day_count: "ACT/365", compounding: "periodic" } } }) });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_bond_analysis", arguments: { operation: "price", cashflows: [100], times: [1], annualYield: 0.05, frequency: 1, dayCount: "ACT/365", compounding: "periodic", currency: "USD" } });

    expect(structured(result)).toMatchObject({ quality: "estimated", units: "currency amount", currency: "USD", limitations: expect.any(Array), sources: [{ provider: "open-finance-analytics" }] });
  });
});
