import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { SecProvider } from "../../src/providers/sec.js";
import { fixtureFetch } from "./fixture-fetch.js";

describe("SecProvider", () => {
  it("preserves company-fact provenance and declares its User-Agent", async () => {
    const fetcher = fixtureFetch({ companyfacts: "sec-companyfacts.json" });
    const provider = new SecProvider(fetcher, new MemoryCache(), "OpenFinance contact@example.com");

    const result = await provider.getCompanyFacts("320193");

    expect(result.sources[0]?.url).toContain("CIK0000320193.json");
    expect(result.data.entityName).toBe("Apple Inc.");
    expect(new Headers(fetcher.calls[0]?.init?.headers).get("user-agent")).toBe("OpenFinance contact@example.com");
  });

  it("maps recent SEC submission columns into filings", async () => {
    const provider = new SecProvider(
      fixtureFetch({ submissions: "sec-submissions.json" }),
      new MemoryCache(),
      "OpenFinance contact@example.com",
    );

    const result = await provider.getFilings("0000320193");

    expect(result.data.filings).toEqual([
      {
        accessionNumber: "0000320193-25-000079",
        filingDate: "2025-10-31",
        form: "10-K",
        primaryDocument: "aapl-20250927.htm",
        reportDate: "2025-09-27",
      },
    ]);
  });

  it("rejects malformed company facts and submissions safely", async () => {
    const provider = new SecProvider(
      fixtureFetch({
        companyfacts: "sec-companyfacts-malformed.json",
        submissions: "sec-submissions-malformed.json",
      }),
      new MemoryCache(),
      "OpenFinance contact@example.com",
    );

    await expect(provider.getCompanyFacts("320193")).rejects.toMatchObject({ code: "invalid_response" });
    await expect(provider.getFilings("320193")).rejects.toMatchObject({ code: "invalid_response" });
  });
});
