export type ProviderErrorOptions = {
  provider: string;
  code: string;
  retryable: boolean;
  cause?: unknown;
};

const SAFE_IDENTIFIER = /^[a-z][a-z0-9_-]{0,63}$/;

function createSafeMessage(provider: string, code: string): string {
  if (
    typeof provider !== "string" ||
    typeof code !== "string" ||
    !SAFE_IDENTIFIER.test(provider) ||
    !SAFE_IDENTIFIER.test(code)
  ) {
    throw new Error("ProviderError requires safe provider and code identifiers");
  }

  return `Provider error [${provider}:${code}]`;
}

export class ProviderError extends Error {
  readonly provider: string;
  readonly code: string;
  readonly retryable: boolean;
  readonly #cause: unknown;

  constructor({ provider, code, retryable, cause }: ProviderErrorOptions) {
    super(createSafeMessage(provider, code));
    this.name = "ProviderError";
    this.provider = provider;
    this.code = code;
    this.retryable = retryable;
    this.#cause = cause;
  }
}
