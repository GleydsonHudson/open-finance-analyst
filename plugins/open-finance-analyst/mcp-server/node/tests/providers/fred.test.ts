import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { FredProvider } from "../../src/providers/fred.js";
import { fixtureFetch } from "./fixture-fetch.js";

describe("FredProvider", () => {
  it("maps missing macro values to null without leaking its key into provenance", async () => {
    const secret = "abcdefghijklmnopqrstuvwxyz123456";
    const provider = new FredProvider(fixtureFetch({ observations: "fred-series.json" }), new MemoryCache(), secret);

    const result = await provider.getSeries("DGS10");

    expect(result.data.observations.some((item) => item.value === null)).toBe(true);
    expect(result.quality).toBe("partial");
    expect(result.sources[0]?.url).not.toContain(secret);
  });

  it("rejects malformed numeric observations", async () => {
    const provider = new FredProvider(
      fixtureFetch({ observations: "fred-series-malformed.json" }),
      new MemoryCache(),
      "abcdefghijklmnopqrstuvwxyz123456",
    );

    await expect(provider.getSeries("DGS10")).rejects.toMatchObject({ code: "invalid_response" });
  });
});
