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
