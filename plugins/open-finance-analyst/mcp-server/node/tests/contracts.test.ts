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

  it("redacts secret values from provider errors", () => {
    const error = new ProviderError({
      provider: "example",
      code: "unauthorized",
      retryable: false,
      message: "token=secret-123 was rejected",
      secrets: ["secret-123"],
    });

    expect(error.message).toBe("token=[REDACTED] was rejected");
    expect(error.provider).toBe("example");
    expect(error.code).toBe("unauthorized");
    expect(error.retryable).toBe(false);
  });

  it("rejects an unredactable error before exposing a raw credential", () => {
    const rawCredential = "secret-456";
    const unsafeOptions = {
      provider: "example",
      code: "unauthorized",
      retryable: false,
      message: `token=${rawCredential} was rejected`,
      secrets: [],
    } as unknown as ProviderErrorOptions;

    let thrown: unknown;
    try {
      new ProviderError(unsafeOptions);
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    expect((thrown as Error).message).toBe(
      "ProviderError requires a non-empty secret set",
    );
    expect((thrown as Error).message).not.toContain(rawCredential);
  });
});
