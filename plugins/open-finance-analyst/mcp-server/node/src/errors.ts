import { redactSecrets } from "./config.js";

export type ProviderErrorOptions = {
  provider: string;
  code: string;
  retryable: boolean;
  message: string;
  secrets?: readonly string[];
};

export class ProviderError extends Error {
  readonly provider: string;
  readonly code: string;
  readonly retryable: boolean;

  constructor({ provider, code, retryable, message, secrets = [] }: ProviderErrorOptions) {
    super(redactSecrets(message, secrets));
    this.name = "ProviderError";
    this.provider = provider;
    this.code = code;
    this.retryable = retryable;
  }
}
