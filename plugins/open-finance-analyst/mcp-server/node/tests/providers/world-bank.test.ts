import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { WorldBankProvider } from "../../src/providers/world-bank.js";
import { fixtureFetch } from "./fixture-fetch.js";

describe("WorldBankProvider", () => {
  it("maps indicator records and preserves the official v2 request", async () => {
    const provider = new WorldBankProvider(
      fixtureFetch({ "/v2/country/USA/indicator/NY.GDP.MKTP.CD": "world-bank-series.json" }),
      new MemoryCache(),
    );

    const result = await provider.getSeries("NY.GDP.MKTP.CD", "USA");

    expect(result.data.observations).toEqual([
      { date: "2024", unit: "NY.GDP.MKTP.CD", value: 29184890000000 },
      { date: "2023", unit: "NY.GDP.MKTP.CD", value: null },
    ]);
    expect(result.sources[0]?.url).toContain("/v2/country/USA/indicator/NY.GDP.MKTP.CD");
  });

  it("rejects structurally malformed indicator records", async () => {
    const provider = new WorldBankProvider(
      fixtureFetch({ "/v2/country/USA/indicator/NY.GDP.MKTP.CD": "world-bank-series-malformed.json" }),
      new MemoryCache(),
    );

    await expect(provider.getSeries("NY.GDP.MKTP.CD", "USA")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});
