import { readFile } from "node:fs/promises";

import { describe, expect, it } from "vitest";

import { extractPdfCandidates } from "../../src/portfolio/pdf.js";

describe("PDF candidate extraction", () => {
  it("preserves page and raw labels while leaving low-confidence data unconfirmed", async () => {
    const statement = await readFile(new URL("./fixtures/statement.pdf", import.meta.url));

    const extraction = await extractPdfCandidates(statement);

    expect(extraction.candidates).toEqual([
      {
        page: 1,
        rawLabel: "ACME 2.5 USD",
        symbol: "ACME",
        quantity: 2.5,
        currency: "USD",
        confidence: 0.9,
        warnings: [],
      },
      {
        page: 2,
        rawLabel: "BETA 1,234 EUR",
        symbol: "BETA",
        currency: "EUR",
        confidence: 0.35,
        warnings: ["Ambiguous quantity; manual confirmation required"],
      },
    ]);
    expect(extraction.warnings).toEqual(["PDF candidates require manual confirmation before portfolio import"]);
    expect(extraction).not.toHaveProperty("positions");
  });
});
