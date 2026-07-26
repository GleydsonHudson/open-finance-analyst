import { describe, expect, it } from "vitest";

import type { BrokerAdapter } from "../../src/portfolio/broker.js";

describe("read-only broker adapter", () => {
  it("exposes no broker mutation or raw transport methods", () => {
    const mockBroker = {
      listAccounts: async () => [],
      getBalances: async (_accountId: string) => [],
      getPositions: async (_accountId: string) => [],
      getTransactions: async (_accountId: string, _range: { start: string; end: string }) => [],
    } satisfies BrokerAdapter;

    expect(Object.keys(mockBroker)).toEqual([
      "listAccounts",
      "getBalances",
      "getPositions",
      "getTransactions",
    ]);
  });
});
