import { describe, expect, it } from "vitest";

import { loadConfig, redactSecrets } from "../src/config.js";

describe("configuration", () => {
  it("maps documented environment names to a frozen configuration", () => {
    const config = loadConfig({
      SEC_USER_AGENT: "Open Finance Analyst contact@example.test",
      FRED_API_KEY: "fred-secret",
      GOOGLE_APPLICATION_CREDENTIALS: "/tmp/google-credentials.json",
      GOOGLE_SHEETS_INTERACTION_TOKEN: "interaction-current",
      GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN: "oauth-value",
      GOOGLE_SHEETS_WRITE_ENABLED: "true",
      PREMIUM_PROVIDER_API_KEY: "premium-secret",
      PREMIUM_PROVIDER_BASE_URL: "https://provider.example/api",
    });

    expect(config).toEqual({
      secUserAgent: "Open Finance Analyst contact@example.test",
      fredApiKey: "fred-secret",
      googleApplicationCredentials: "/tmp/google-credentials.json",
      googleSheetsInteractionToken: "interaction-current",
      googleSheetsOAuthAccessToken: "oauth-value",
      googleSheetsWriteEnabled: true,
      premiumProviderApiKey: "premium-secret",
      premiumProviderBaseUrl: "https://provider.example/api",
    });
    expect(Object.isFrozen(config)).toBe(true);
  });

  it("defaults sheet writes to disabled", () => {
    expect(loadConfig({}).googleSheetsWriteEnabled).toBe(false);
  });

  it("rejects invalid sheet-write boolean values", () => {
    expect(() =>
      loadConfig({ GOOGLE_SHEETS_WRITE_ENABLED: "enabled" }),
    ).toThrow("GOOGLE_SHEETS_WRITE_ENABLED");
  });

  it("redacts configured secrets", () => {
    expect(redactSecrets("token=secret-123", ["secret-123"])).toBe(
      "token=[REDACTED]",
    );
  });

  it("redacts every occurrence while ignoring empty secrets", () => {
    expect(
      redactSecrets("secret-123/secret-123", ["", "secret-123"]),
    ).toBe("[REDACTED]/[REDACTED]");
  });
});
