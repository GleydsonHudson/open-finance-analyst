import { z } from "zod";

export type AppConfig = {
  secUserAgent?: string;
  fredApiKey?: string;
  googleApplicationCredentials?: string;
  googleSheetsInteractionToken?: string;
  googleSheetsOAuthAccessToken?: string;
  googleSheetsWriteEnabled: boolean;
  premiumProviderApiKey?: string;
  premiumProviderBaseUrl?: string;
};

export type Environment = Readonly<Record<string, string | undefined>>;

export const EnvironmentSchema = z.object({
  SEC_USER_AGENT: z.string().optional(),
  FRED_API_KEY: z.string().optional(),
  GOOGLE_APPLICATION_CREDENTIALS: z.string().optional(),
  GOOGLE_SHEETS_INTERACTION_TOKEN: z.string().optional(),
  GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN: z.string().optional(),
  GOOGLE_SHEETS_WRITE_ENABLED: z.enum(["true", "false"]).optional().default("false"),
  PREMIUM_PROVIDER_API_KEY: z.string().optional(),
  PREMIUM_PROVIDER_BASE_URL: z.string().optional(),
});

export const ConfigSchema = EnvironmentSchema.transform(
  (environment): Readonly<AppConfig> =>
    Object.freeze({
      secUserAgent: environment.SEC_USER_AGENT,
      fredApiKey: environment.FRED_API_KEY,
      googleApplicationCredentials: environment.GOOGLE_APPLICATION_CREDENTIALS,
      googleSheetsInteractionToken: environment.GOOGLE_SHEETS_INTERACTION_TOKEN,
      googleSheetsOAuthAccessToken: environment.GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN,
      googleSheetsWriteEnabled: environment.GOOGLE_SHEETS_WRITE_ENABLED === "true",
      premiumProviderApiKey: environment.PREMIUM_PROVIDER_API_KEY,
      premiumProviderBaseUrl: environment.PREMIUM_PROVIDER_BASE_URL,
    }),
);

export function loadConfig(environment: Environment = process.env): Readonly<AppConfig> {
  return ConfigSchema.parse(environment);
}

export function redactSecrets(value: string, secrets: readonly string[]): string {
  return secrets
    .filter((secret) => secret.length > 0)
    .sort((left, right) => right.length - left.length)
    .reduce((redacted, secret) => redacted.split(secret).join("[REDACTED]"), value);
}
