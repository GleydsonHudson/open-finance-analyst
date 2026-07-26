import { describe, expect, it } from "vitest";

import {
  MoneySchema,
  PortfolioSchema,
  ProviderError,
  SourceRefSchema,
  ToolEnvelopeSchema,
} from "../src/contracts.js";
import type { ProviderErrorOptions } from "../src/errors.js";

describe("shared finance contracts", () => {
  it("requires provenance and retrieval time", () => {
    const parsed = ToolEnvelopeSchema.safeParse({ data: { value: 1 } });

    expect(parsed.success).toBe(false);
  });

  it("accepts a complete envelope with source provenance", () => {
    const parsed = ToolEnvelopeSchema.safeParse({
      data: { value: 1 },
      quality: "verified",
      sources: [
        {
          provider: "Example provider",
          url: "https://example.com/data",
          retrievedAt: "2026-07-26T10:00:00.000Z",
        },
      ],
      retrievedAt: "2026-07-26T10:00:01.000Z",
      warnings: [],
    });

    expect(parsed.success).toBe(true);
  });

  it("requires core money and source fields", () => {
    expect(MoneySchema.safeParse({ amount: 12.5 }).success).toBe(false);
    expect(
      SourceRefSchema.safeParse({
        provider: "Example provider",
        url: "https://example.com/data",
      }).success,
    ).toBe(false);
  });

  it("validates a portfolio position including an optional cost basis", () => {
    const parsed = PortfolioSchema.safeParse({
      baseCurrency: "EUR",
      taxResidence: "IT",
      positions: [
        {
          symbol: "ACME",
          quantity: 2,
          currency: "USD",
          costBasis: { amount: 50, currency: "USD" },
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });

  it.each([
    { baseCurrency: "EUR", positions: [], unexpected: true },
    { baseCurrency: "EUR", positions: [{ symbol: "ACME", quantity: 2, currency: "USD", unexpected: true }] },
    { baseCurrency: "EUR", positions: [{ symbol: "ACME", quantity: 2, currency: "USD", costBasis: { amount: 50, currency: "USD", unexpected: true } }] },
  ])("rejects unknown fields at every nested portfolio boundary", (portfolio) => {
    expect(PortfolioSchema.safeParse(portfolio).success).toBe(false);
  });

  it("creates a deterministic safe timeout error without secrets", () => {
    const error = new ProviderError({
      provider: "example",
      code: "timeout",
      retryable: true,
    });

    expect(error.message).toBe("Provider error [example:timeout]");
    expect(error.provider).toBe("example");
    expect(error.code).toBe("timeout");
    expect(error.retryable).toBe(true);
  });

  it("keeps an opaque raw cause out of public error data", () => {
    const rawCredential = "secret-456";
    const error = new ProviderError({
      provider: "example",
      code: "malformed_response",
      retryable: false,
      cause: new Error(`token=${rawCredential} was rejected`),
    });

    expect(error.message).toBe("Provider error [example:malformed_response]");
    expect(error.message).not.toContain(rawCredential);
    expect(JSON.stringify(error)).not.toContain(rawCredential);
    expect(Object.keys(error)).not.toContain("cause");
  });

  it("rejects unsafe provider and code identifiers without echoing them", () => {
    const unsafeIdentifier = "provider token=secret-789";
    const unsafeOptions = [
      { provider: unsafeIdentifier, code: "timeout", retryable: false },
      { provider: "example", code: unsafeIdentifier, retryable: false },
    ] as unknown as ProviderErrorOptions[];

    for (const options of unsafeOptions) {
    let thrown: unknown;
    try {
        new ProviderError(options);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).message).toBe(
        "ProviderError requires safe provider and code identifiers",
      );
      expect((thrown as Error).message).not.toContain(unsafeIdentifier);
    }
  });

  it("rejects hostile non-string identifiers before they can be interpolated", () => {
    const rawCredential = "token=secret-987";
    const createHostileIdentifier = () => {
      let conversions = 0;
      return {
        toString() {
          conversions += 1;
          return conversions === 1 ? "example" : rawCredential;
        },
      };
    };
    const unsafeOptions = [
      {
        provider: createHostileIdentifier(),
        code: "timeout",
        retryable: false,
      },
      {
        provider: "example",
        code: createHostileIdentifier(),
        retryable: false,
      },
    ] as unknown as ProviderErrorOptions[];

    for (const options of unsafeOptions) {
      let thrown: unknown;
      try {
        new ProviderError(options);
      } catch (error) {
        thrown = error;
      }

      expect(thrown).toBeInstanceOf(Error);
      expect((thrown as Error).message).toBe(
        "ProviderError requires safe provider and code identifiers",
      );
      expect((thrown as Error).message).not.toContain(rawCredential);
    }
  });
});
