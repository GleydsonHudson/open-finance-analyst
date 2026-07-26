import { describe, expect, it, vi } from "vitest";

import { ProviderError } from "../../src/contracts.js";
import { HttpClient } from "../../src/providers/http.js";

describe("HttpClient", () => {
  it("rejects non-HTTPS requests before transport", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const client = new HttpClient({ fetch: fetcher, provider: "test" });

    await expect(client.getJson("http://official.example/data")).rejects.toMatchObject({
      code: "invalid_url",
      provider: "test",
      retryable: false,
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("retries 429 and 5xx responses but not other 4xx responses", async () => {
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("busy", { status: 429 }))
      .mockResolvedValueOnce(new Response("down", { status: 503 }))
      .mockResolvedValueOnce(new Response('{"ok":true}', { status: 200 }));
    const sleep = vi.fn(async () => undefined);
    const client = new HttpClient({ fetch: fetcher, maxRetries: 2, provider: "test", sleep });

    await expect(client.getJson("https://official.example/data")).resolves.toEqual({ ok: true });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(sleep).toHaveBeenCalledTimes(2);

    const rejectedFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response("bad", { status: 404 }));
    const rejectedClient = new HttpClient({ fetch: rejectedFetch, maxRetries: 2, provider: "test", sleep });
    await expect(rejectedClient.getJson("https://official.example/missing")).rejects.toBeInstanceOf(ProviderError);
    expect(rejectedFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects oversized responses without exposing the URL", async () => {
    const secret = "secret-in-url";
    const client = new HttpClient({
      fetch: async () => new Response("123456", { status: 200 }),
      maxResponseBytes: 5,
      provider: "test",
    });

    const error = await client.getJson(`https://official.example/data?api_key=${secret}`).catch((cause) => cause);
    expect(error).toMatchObject({ code: "response_too_large", message: "Provider error [test:response_too_large]" });
    expect(JSON.stringify(error)).not.toContain(secret);
  });
});
