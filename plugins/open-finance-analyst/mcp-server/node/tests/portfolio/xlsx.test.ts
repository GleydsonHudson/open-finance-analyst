import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { parseXlsxPortfolio } from "../../src/portfolio/xlsx.js";

const fixture = new URL("./fixtures/portfolio.xlsx", import.meta.url);

describe("XLSX portfolio ingestion", () => {
  it("reads the first worksheet and maps explicit aliases", async () => {
    const workbook = await readFile(fixture);

    await expect(parseXlsxPortfolio(workbook, { baseCurrency: "EUR" })).resolves.toEqual({
      baseCurrency: "EUR",
      positions: [
        { symbol: "ACME", quantity: 2.5, currency: "USD" },
        {
          symbol: "BETA",
          quantity: 3,
          currency: "EUR",
          costBasis: { amount: 18.25, currency: "EUR" },
        },
      ],
    });
  });

  it("rejects workbook cells whose numeric text is ambiguous", async () => {
    const workbook = await readFile(new URL("./fixtures/portfolio-ambiguous.xlsx", import.meta.url));

    await expect(parseXlsxPortfolio(workbook, { baseCurrency: "EUR" })).rejects.toThrow(/ambiguous/i);
  });
});
