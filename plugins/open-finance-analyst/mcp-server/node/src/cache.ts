import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

type Clock = () => number;
type CacheParameters = Record<string, unknown>;

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

type FileCacheOptions = {
  clock?: Clock;
  directory: string;
};

const SENSITIVE_PARAMETER_TOKENS = new Set([
  "auth",
  "authorization",
  "cookie",
  "credential",
  "credentials",
  "key",
  "password",
  "secret",
  "session",
  "token",
]);

const SENSITIVE_COMPOUND_IDENTIFIERS = new Set([
  "apikey",
  "accesskey",
  "secretkey",
  "clientsecret",
  "accesstoken",
  "refreshtoken",
  "authtoken",
  "sessionid",
  "sessiontoken",
  "googleapplicationcredentials",
  "authorizationheader",
  "cookieheader",
  "passwordhash",
  "credentialpath",
]);

function identifierTokens(identifier: string): string[] {
  return identifier
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z])([A-Z][a-z])/g, "$1 $2")
    .split(/[^A-Za-z0-9]+/)
    .filter((token) => token.length > 0)
    .map((token) => token.toLowerCase());
}

function isSensitiveParameterName(name: string): boolean {
  const normalized = name.replace(/[^A-Za-z0-9]/g, "").toLowerCase();
  return (
    SENSITIVE_COMPOUND_IDENTIFIERS.has(normalized) ||
    identifierTokens(name).some((token) => SENSITIVE_PARAMETER_TOKENS.has(token))
  );
}

function canonicalize(value: unknown, key = ""): unknown {
  if (isSensitiveParameterName(key)) {
    throw new Error("Cache parameters must not include sensitive values");
  }

  if (Array.isArray(value)) {
    return value.map((item) => canonicalize(item));
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([entryKey, entryValue]) => [entryKey, canonicalize(entryValue, entryKey)]),
    );
  }

  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new Error("Cache parameters must contain only finite numbers");
  }

  if (["string", "number", "boolean"].includes(typeof value) || value === null) {
    return value;
  }

  throw new Error("Cache parameters must be JSON-compatible values");
}

export function createCacheKey(provider: string, endpoint: string, parameters: CacheParameters): string {
  return createHash("sha256")
    .update(`${provider}\n${endpoint}\n${JSON.stringify(canonicalize(parameters))}`)
    .digest("hex");
}

export function defaultCacheDirectory(
  platform = process.platform,
  environment: Readonly<Record<string, string | undefined>> = process.env,
  homeDirectory = homedir(),
): string {
  if (platform === "win32") {
    return join(environment.LOCALAPPDATA ?? environment.APPDATA ?? homeDirectory, "OpenFinanceAnalyst", "cache");
  }

  if (platform === "darwin") {
    return join(homeDirectory, "Library", "Caches", "open-finance-analyst");
  }

  return join(environment.XDG_CACHE_HOME ?? join(homeDirectory, ".cache"), "open-finance-analyst");
}

export class MemoryCache {
  #clock: Clock;
  readonly #entries = new Map<string, CacheEntry<unknown>>();

  constructor(clock: Clock = Date.now) {
    this.#clock = clock;
  }

  setClock(clock: Clock): void {
    this.#clock = clock;
  }

  get<T>(key: string): T | undefined {
    const entry = this.#entries.get(key);
    if (entry === undefined) {
      return undefined;
    }

    if (entry.expiresAt <= this.#clock()) {
      this.#entries.delete(key);
      return undefined;
    }

    return entry.value as T;
  }

  set<T>(key: string, value: T, ttlMs: number): void {
    this.#entries.set(key, { expiresAt: this.#clock() + ttlMs, value });
  }
}

export class FileCache {
  readonly #clock: Clock;
  readonly #directory: string;

  constructor({ directory, clock = Date.now }: FileCacheOptions) {
    this.#clock = clock;
    this.#directory = directory;
  }

  get directory(): string {
    return this.#directory;
  }

  async get<T>(key: string): Promise<T | undefined> {
    const path = this.pathFor(key);
    let entry: CacheEntry<T>;

    try {
      entry = JSON.parse(await readFile(path, "utf8")) as CacheEntry<T>;
    } catch {
      return undefined;
    }

    if (typeof entry.expiresAt !== "number" || entry.expiresAt <= this.#clock()) {
      await rm(path, { force: true });
      return undefined;
    }

    return entry.value;
  }

  async set<T>(key: string, value: T, ttlMs: number): Promise<void> {
    const path = this.pathFor(key);
    const temporaryPath = join(dirname(path), `.${key}.${randomUUID()}.tmp`);
    const entry: CacheEntry<T> = { expiresAt: this.#clock() + ttlMs, value };

    await mkdir(this.#directory, { recursive: true });
    await writeFile(temporaryPath, JSON.stringify(entry), "utf8");
    await rename(temporaryPath, path);
  }

  private pathFor(key: string): string {
    if (!/^[a-zA-Z0-9_-]+$/.test(key)) {
      throw new Error("Cache key must be a safe identifier");
    }

    return join(this.#directory, `${key}.json`);
  }
}
