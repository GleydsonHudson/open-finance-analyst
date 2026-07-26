import { afterEach, describe, expect, it } from "vitest";

import { connectTools, structured } from "./helpers.js";

const connections: Array<Awaited<ReturnType<typeof connectTools>>> = [];
afterEach(async () => Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()]))));

describe("risk tool", () => {
  it("returns sourced deterministic metrics with explicit conventions", async () => {
    const connection = await connectTools({ pythonCall: async () => ({ id: "1", ok: true, result: { max_drawdown: -0.25, conventions: { confidence: 0.95, frequency: 252, missing_data_policy: "reject", return_convention: "simple" } } }) });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_risk_metrics", arguments: { prices: [100, 120, 90, 110], confidence: 0.95, frequency: 252, returnConvention: "simple", missingDataPolicy: "reject" } });

    expect(structured(result)).toMatchObject({ quality: "estimated", units: "decimal returns and ratios", currency: null, limitations: expect.any(Array), sources: [{ provider: "open-finance-analytics" }] });
  });
});
