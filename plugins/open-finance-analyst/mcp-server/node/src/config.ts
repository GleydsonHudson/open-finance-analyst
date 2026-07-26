export type AppConfig = {
  secUserAgent?: string;
  fredApiKey?: string;
  googleApplicationCredentials?: string;
  googleSheetsWriteEnabled: boolean;
  premiumProviderApiKey?: string;
  premiumProviderBaseUrl?: string;
};

export type Environment = Readonly<Record<string, string | undefined>>;

export function loadConfig(environment: Environment = process.env): Readonly<AppConfig> {
  return Object.freeze({
    secUserAgent: environment.SEC_USER_AGENT,
    fredApiKey: environment.FRED_API_KEY,
    googleApplicationCredentials: environment.GOOGLE_APPLICATION_CREDENTIALS,
    googleSheetsWriteEnabled: environment.GOOGLE_SHEETS_WRITE_ENABLED === "true",
    premiumProviderApiKey: environment.PREMIUM_PROVIDER_API_KEY,
    premiumProviderBaseUrl: environment.PREMIUM_PROVIDER_BASE_URL,
  });
}

export function redactSecrets(value: string, secrets: readonly string[]): string {
  return secrets
    .filter((secret) => secret.length > 0)
    .sort((left, right) => right.length - left.length)
    .reduce((redacted, secret) => redacted.split(secret).join("[REDACTED]"), value);
}
