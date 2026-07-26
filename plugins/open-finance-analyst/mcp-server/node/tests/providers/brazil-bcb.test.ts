import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { BrazilBcbProvider } from "../../src/providers/brazil-bcb.js";
import { fixtureFetch } from "./fixture-fetch.js";

describe("BrazilBcbProvider", () => {
  it("normalizes SGS dates and missing observations", async () => {
    const provider = new BrazilBcbProvider(
      fixtureFetch({ "bcdata.sgs.1178": "brazil-bcb-series.json" }),
      new MemoryCache(),
    );

    const result = await provider.getSeries(1178, "percent_per_year");

    expect(result.data.observations).toEqual([
      { date: "2026-07-23", unit: "percent_per_year", value: 14.9 },
      { date: "2026-07-24", unit: "percent_per_year", value: null },
    ]);
    expect(result.quality).toBe("partial");
  });

  it("rejects malformed SGS numeric values", async () => {
    const provider = new BrazilBcbProvider(
      fixtureFetch({ "bcdata.sgs.1178": "brazil-bcb-series-malformed.json" }),
      new MemoryCache(),
    );

    await expect(provider.getSeries(1178, "percent_per_year")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});
