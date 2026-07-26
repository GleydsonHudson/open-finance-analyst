import { describe, expect, it } from "vitest";

import { parseCsvPortfolio } from "../../src/portfolio/csv.js";

describe("CSV portfolio ingestion", () => {
  it("maps only documented aliases into validated positions", () => {
    const portfolio = parseCsvPortfolio(
      [
        "Ticker;Quantidade;Moeda;Preco Medio;Moeda do Custo",
        'ACME;2,5;USD;"12,50";USD',
      ].join("\n"),
      { baseCurrency: "EUR", taxResidence: "IT" },
    );

    expect(portfolio).toEqual({
      baseCurrency: "EUR",
      taxResidence: "IT",
      positions: [
        {
          symbol: "ACME",
          quantity: 2.5,
          currency: "USD",
          costBasis: { amount: 12.5, currency: "USD" },
        },
      ],
    });
  });

  it.each(["1,234", "1.234"])("rejects the ambiguous numeric spelling %s", (quantity) => {
    const csv = `symbol,quantity,currency\nACME,"${quantity}",USD`;

    expect(() => parseCsvPortfolio(csv, { baseCurrency: "EUR" })).toThrow(/ambiguous/i);
  });

  it("rejects an unknown header instead of guessing its meaning", () => {
    const csv = "instrument,amount,ccy\nACME,2,USD";

    expect(() => parseCsvPortfolio(csv, { baseCurrency: "EUR" })).toThrow(/symbol/i);
  });

  it.each([
    'symbol,quantity,currency\nBRK""B,2,USD',
    'symbol,quantity,currency\n"BRK"B,2,USD',
  ])("rejects malformed quote placement in %s", (csv) => {
    expect(() => parseCsvPortfolio(csv, { baseCurrency: "EUR" })).toThrow(/quote/i);
  });
});
