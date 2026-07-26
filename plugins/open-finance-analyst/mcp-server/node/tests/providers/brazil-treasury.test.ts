import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { BrazilTreasuryProvider } from "../../src/providers/brazil-treasury.js";
import { fixtureFetch } from "./fixture-fetch.js";

describe("BrazilTreasuryProvider", () => {
  it("resolves the active CKAN CSV resource and maps localized bond values", async () => {
    const fetcher = fixtureFetch({
      package_show: "brazil-treasury-package.json",
      precotaxatesourodireto: "brazil-treasury-bonds.json",
    });
    const provider = new BrazilTreasuryProvider(fetcher, new MemoryCache());

    const result = await provider.getBonds();

    expect(result.data.bonds).toEqual([
      {
        baseDate: "2026-07-24",
        buyPrice: 16789.12,
        buyRate: 0.055,
        maturityDate: "2029-03-01",
        name: "Tesouro Selic",
        sellPrice: 16701.34,
        sellRate: 0.065,
      },
    ]);
    expect(result.sources).toHaveLength(2);
    expect(fetcher.calls).toHaveLength(2);
  });

  it("rejects malformed CKAN metadata and malformed localized numbers", async () => {
    const malformedMetadata = new BrazilTreasuryProvider(
      fixtureFetch({ package_show: "brazil-treasury-package-malformed.json" }),
      new MemoryCache(),
    );
    const malformedCsv = new BrazilTreasuryProvider(
      fixtureFetch({
        package_show: "brazil-treasury-package.json",
        precotaxatesourodireto: "brazil-treasury-bonds-malformed.json",
      }),
      new MemoryCache(),
    );

    await expect(malformedMetadata.getBonds()).rejects.toMatchObject({ code: "invalid_response" });
    await expect(malformedCsv.getBonds()).rejects.toMatchObject({ code: "invalid_response" });
  });
});
