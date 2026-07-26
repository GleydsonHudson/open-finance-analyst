import { redactSecrets } from "./config.js";

export type ProviderErrorOptions = {
  provider: string;
  code: string;
  retryable: boolean;
  message: string;
  secrets: readonly [string, ...string[]];
};

export class ProviderError extends Error {
  readonly provider: string;
  readonly code: string;
  readonly retryable: boolean;

  constructor({ provider, code, retryable, message, secrets }: ProviderErrorOptions) {
    const usableSecrets = secrets.filter((secret) => secret.length > 0);
    if (usableSecrets.length === 0) {
      throw new Error("ProviderError requires a non-empty secret set");
    }

    super(redactSecrets(message, usableSecrets));
    this.name = "ProviderError";
    this.provider = provider;
    this.code = code;
    this.retryable = retryable;
  }
}
