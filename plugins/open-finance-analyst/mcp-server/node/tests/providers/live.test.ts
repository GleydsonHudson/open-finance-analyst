import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { BrazilBcbProvider } from "../../src/providers/brazil-bcb.js";
import { BrazilTreasuryProvider } from "../../src/providers/brazil-treasury.js";
import { FredProvider } from "../../src/providers/fred.js";
import { SecProvider } from "../../src/providers/sec.js";
import { UsTreasuryProvider } from "../../src/providers/us-treasury.js";
import { WorldBankProvider } from "../../src/providers/world-bank.js";

const live = process.env.LIVE_FINANCE_TESTS === "1";

describe.skipIf(!live)("official provider live checks", () => {
  it.runIf(Boolean(process.env.SEC_USER_AGENT))("checks SEC company facts", async () => {
    const result = await new SecProvider(fetch, new MemoryCache(), process.env.SEC_USER_AGENT!).getCompanyFacts("320193");
    expect(result.sources[0]?.provider).toBe("sec");
  });

  it.runIf(Boolean(process.env.FRED_API_KEY))("checks FRED observations when its key is configured", async () => {
    const result = await new FredProvider(fetch, new MemoryCache(), process.env.FRED_API_KEY!).getSeries("DGS10");
    expect(result.data.observations.length).toBeGreaterThan(0);
  });

  it("checks World Bank v2", async () => {
    const result = await new WorldBankProvider(fetch, new MemoryCache()).getSeries("NY.GDP.MKTP.CD", "USA");
    expect(result.data.observations.length).toBeGreaterThan(0);
  });

  it("checks U.S. Treasury Fiscal Data", async () => {
    const result = await new UsTreasuryProvider(fetch, new MemoryCache()).getBonds(1);
    expect(result.data.bonds.length).toBe(1);
  });

  it("checks BCB SGS", async () => {
    const result = await new BrazilBcbProvider(fetch, new MemoryCache()).getSeries(1178, "percent_per_year");
    expect(result.data.observations.length).toBeGreaterThan(0);
  });

  it("checks Tesouro Transparente CKAN", async () => {
    const result = await new BrazilTreasuryProvider(fetch, new MemoryCache()).getBonds();
    expect(result.data.bonds.length).toBeGreaterThan(0);
  });
});
