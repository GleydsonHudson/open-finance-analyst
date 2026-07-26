import { describe, expect, it, vi } from "vitest";

import { GoogleSheetsPortfolio } from "../../src/portfolio/google-sheets.js";

function createSheets(fetchImpl: typeof fetch, overrides: Record<string, unknown> = {}) {
  return new GoogleSheetsPortfolio({
    auth: { kind: "oauth", accessToken: "oauth-secret" },
    config: { googleSheetsWriteEnabled: true },
    fetch: fetchImpl,
    isCurrentInteractionToken: (token) => token === "interaction-current",
    ...overrides,
  });
}

describe("Google Sheets portfolio integration", () => {
  it("reads positions through Sheets v4 values.get", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({ values: [["Symbol", "Quantity", "Currency"], ["ACME", "2.5", "USD"]] }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const sheets = createSheets(fetchImpl);

    await expect(
      sheets.readPositions({ spreadsheetId: "sheet-id", range: "Holdings!A1:C2", baseCurrency: "EUR" }),
    ).resolves.toEqual({
      baseCurrency: "EUR",
      positions: [{ symbol: "ACME", quantity: 2.5, currency: "USD" }],
    });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(
      "https://sheets.googleapis.com/v4/spreadsheets/sheet-id/values/Holdings!A1%3AC2?majorDimension=ROWS",
    );
    expect(init).toMatchObject({ method: "GET" });
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer oauth-secret");
  });

  it("reads back the cost-basis headers emitted by writes", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          values: [
            ["symbol", "quantity", "currency", "costBasis", "costBasisCurrency"],
            ["ACME", 2.5, "USD", 12.5, "USD"],
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
    const sheets = createSheets(fetchImpl);

    await expect(
      sheets.readPositions({ spreadsheetId: "sheet-id", range: "Holdings!A1:E2", baseCurrency: "EUR" }),
    ).resolves.toEqual({
      baseCurrency: "EUR",
      positions: [
        {
          symbol: "ACME",
          quantity: 2.5,
          currency: "USD",
          costBasis: { amount: 12.5, currency: "USD" },
        },
      ],
    });
  });

  it("cancels a streamed response without Content-Length as soon as it exceeds 10 MiB", async () => {
    let cancelled = false;
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
      pull(controller) {
        pulls += 1;
        if (pulls === 1) controller.enqueue(new Uint8Array(6 * 1024 * 1024));
        else if (pulls === 2) controller.enqueue(new Uint8Array(5 * 1024 * 1024));
        else {
          controller.enqueue(Uint8Array.of(0));
          controller.close();
        }
      },
    }, { highWaterMark: 0 });
    const response = new Response(body, { status: 200 });
    const sheets = createSheets(async () => response);

    expect(response.headers.get("content-length")).toBeNull();
    await expect(
      sheets.readPositions({ spreadsheetId: "sheet-id", range: "Holdings!A1:C2", baseCurrency: "EUR" }),
    ).rejects.toThrow(/10 MiB/i);
    expect(cancelled).toBe(true);
    expect(pulls).toBe(2);
  });

  it("keeps the timeout active while a response body stalls", async () => {
    let cancelled = false;
    let requestSignal: AbortSignal | undefined;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
      },
    });
    const sheets = createSheets(async (_input, init) => {
      requestSignal = init?.signal ?? undefined;
      return new Response(body, { status: 200 });
    }, { timeoutMs: 10 });

    const outcome = await Promise.race([
      sheets.readPositions({ spreadsheetId: "sheet-id", range: "Holdings!A1:C2", baseCurrency: "EUR" })
        .catch((error: unknown) => error),
      new Promise<string>((resolve) => setTimeout(() => resolve("hung"), 50)),
    ]);

    expect(outcome).toBeInstanceOf(Error);
    expect((outcome as Error).message).toMatch(/timed out/i);
    expect(requestSignal?.aborted).toBe(true);
    expect(cancelled).toBe(true);
  });

  it("blocks Sheets writes without approval before making a request", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const sheets = createSheets(fetchImpl);

    await expect(
      sheets.writePositions(
        {
          spreadsheetId: "sheet-id",
          range: "Holdings!A1",
          portfolio: { baseCurrency: "EUR", positions: [] },
        },
        { writeApproved: false, interactionToken: "interaction-current" },
      ),
    ).rejects.toThrow(/approval/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it.each([
    {
      name: "write feature flag",
      overrides: { config: { googleSheetsWriteEnabled: false } },
      options: { writeApproved: true, interactionToken: "interaction-current" },
      pattern: /disabled/i,
    },
    {
      name: "OAuth",
      overrides: { auth: { kind: "service-account", accessToken: "service-secret" } },
      options: { writeApproved: true, interactionToken: "interaction-current" },
      pattern: /oauth/i,
    },
    {
      name: "current interaction confirmation",
      overrides: {},
      options: { writeApproved: true, interactionToken: "interaction-old" },
      pattern: /interaction/i,
    },
  ])("blocks writes without $name", async ({ overrides, options, pattern }) => {
    const fetchImpl = vi.fn<typeof fetch>();
    const sheets = createSheets(fetchImpl, overrides);

    await expect(
      sheets.writePositions(
        {
          spreadsheetId: "sheet-id",
          range: "Holdings!A1",
          portfolio: { baseCurrency: "EUR", positions: [] },
        },
        options,
      ),
    ).rejects.toThrow(pattern);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("writes approved positions through Sheets v4 values.update", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ updatedRows: 2 }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const sheets = createSheets(fetchImpl);

    await expect(
      sheets.writePositions(
        {
          spreadsheetId: "sheet-id",
          range: "Holdings!A1",
          portfolio: {
            baseCurrency: "EUR",
            positions: [{ symbol: "ACME", quantity: 2.5, currency: "USD" }],
          },
        },
        { writeApproved: true, interactionToken: "interaction-current" },
      ),
    ).resolves.toEqual({ updatedRows: 2 });

    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(
      "https://sheets.googleapis.com/v4/spreadsheets/sheet-id/values/Holdings!A1?valueInputOption=RAW",
    );
    expect(init).toMatchObject({ method: "PUT" });
    expect(JSON.parse(String(init?.body))).toEqual({
      majorDimension: "ROWS",
      values: [["symbol", "quantity", "currency", "costBasis", "costBasisCurrency"], ["ACME", 2.5, "USD", "", ""]],
    });
  });
});
