import { createHash } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { createCacheKey, FileCache, MemoryCache } from "../src/cache.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })),
  );
});

describe("MemoryCache", () => {
  it("expires entries at the provider TTL", () => {
    const cache = new MemoryCache(() => 10_000);

    cache.set("key", { value: 1 }, 500);
    cache.setClock(() => 10_501);

    expect(cache.get("key")).toBeUndefined();
  });
});

describe("cache keys", () => {
  it("hashes provider, endpoint, and canonical non-secret parameters", () => {
    const key = createCacheKey("fred", "/series/observations", {
      series_id: "CPIAUCSL",
      units: "pc1",
    });

    const expected = createHash("sha256")
      .update('fred\n/series/observations\n{"series_id":"CPIAUCSL","units":"pc1"}')
      .digest("hex");

    expect(key).toBe(expected);
    expect(
      createCacheKey("fred", "/series/observations", {
        units: "pc1",
        series_id: "CPIAUCSL",
      }),
    ).toBe(key);
  });

  it("keeps null cacheable but rejects every non-finite number", () => {
    expect(createCacheKey("fred", "/series/observations", { value: null })).toMatch(/^[a-f0-9]{64}$/);

    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => createCacheKey("fred", "/series/observations", { value })).toThrow(
        "Cache parameters must contain only finite numbers",
      );
    }
  });

  it("rejects sensitive parameter names at every nesting level", () => {
    const parameters = [
      { request: { credentials: "private" } },
      { request: [{ cookie: "private" }] },
      { request: { sessionId: "private" } },
      { request: [{ googleApplicationCredentials: "private" }] },
      { request: { authorization: "private" } },
      { request: [{ apiKey: "private" }] },
      { request: { "access token": "private" } },
      { request: [{ "client-secret": "private" }] },
      { request: { password: "private" } },
    ];

    for (const parameter of parameters) {
      expect(() => createCacheKey("fred", "/series/observations", parameter)).toThrow(
        "Cache parameters must not include sensitive values",
      );
    }
  });

  it("rejects lowercase and uppercase concatenated sensitive identifiers", () => {
    const names = [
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
    ];

    for (const name of names.flatMap((identifier) => [identifier, identifier.toUpperCase()])) {
      expect(() => createCacheKey("fred", "/series/observations", { request: { [name]: "private" } })).toThrow(
        "Cache parameters must not include sensitive values",
      );
    }
  });

  it("allows ordinary identifiers that only contain sensitive token substrings", () => {
    const parameters = {
      author: "Gleydson",
      keywords: ["finance"],
      monkey: true,
      nested: [{ keyboardLayout: "IT" }],
      "ordinary.identifier": 1,
    };

    expect(() => createCacheKey("fred", "/series/observations", parameters)).not.toThrow();
    expect(createCacheKey("fred", "/series/observations", parameters)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("canonically hashes nested ordinary parameters", () => {
    const key = createCacheKey("fred", "/series/observations", {
      query: { frequency: "monthly", filters: [{ units: "pc1", series_id: "CPI" }] },
      page: 2,
    });

    const expected = createHash("sha256")
      .update('fred\n/series/observations\n{"page":2,"query":{"filters":[{"series_id":"CPI","units":"pc1"}],"frequency":"monthly"}}')
      .digest("hex");

    expect(key).toBe(expected);
  });
});

describe("FileCache", () => {
  it("persists entries outside the source tree and expires them with its injected clock", async () => {
    const directory = await mkdtemp(join(tmpdir(), "open-finance-cache-"));
    temporaryDirectories.push(directory);
    let now = 10_000;
    const cache = new FileCache({ directory, clock: () => now });

    await cache.set("provider-key", { value: 1 }, 500);

    expect(await cache.get<{ value: number }>("provider-key")).toEqual({ value: 1 });
    expect(await readdir(directory)).toEqual(["provider-key.json"]);

    now = 10_501;
    expect(await cache.get("provider-key")).toBeUndefined();
  });
});
