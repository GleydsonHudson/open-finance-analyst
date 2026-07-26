import { mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { GoogleSheetsPortfolio } from "../../src/portfolio/google-sheets.js";
import { connectTools, structured } from "./helpers.js";

const connections: Array<Awaited<ReturnType<typeof connectTools>>> = [];
const directories: string[] = [];
afterEach(async () => {
  await Promise.all(connections.splice(0).map(({ client, server }) => Promise.all([client.close(), server.close()])));
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe("portfolio tools", () => {
  it("imports a canonical workspace-confined CSV and reports local provenance", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "finance-workspace-"));
    directories.push(workspaceRoot);
    await writeFile(join(workspaceRoot, "holdings.csv"), "symbol,quantity,currency\nABC,2,USD\n", "utf8");
    const connection = await connectTools({ workspaceRoot });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_import_portfolio", arguments: { path: "holdings.csv", baseCurrency: "EUR" } });

    expect(structured(result)).toMatchObject({
      data: { baseCurrency: "EUR", positions: [{ symbol: "ABC", quantity: 2, currency: "USD" }] },
      quality: "verified",
      sources: [{ provider: "workspace-file", url: "workspace://holdings.csv" }],
      currency: "EUR",
      limitations: expect.any(Array),
    });
  });

  it("rejects a symlink whose canonical target escapes the workspace", async () => {
    const workspaceRoot = await mkdtemp(join(tmpdir(), "finance-workspace-"));
    const outsideRoot = await mkdtemp(join(tmpdir(), "finance-outside-"));
    directories.push(workspaceRoot, outsideRoot);
    const outside = join(outsideRoot, "private.csv");
    await writeFile(outside, "symbol,quantity,currency\nSECRET,1,USD\n", "utf8");
    await symlink(outside, join(workspaceRoot, "linked.csv"));
    const connection = await connectTools({ workspaceRoot });
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_import_portfolio", arguments: { path: "linked.csv", baseCurrency: "EUR" } });

    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).not.toContain("SECRET");
  });

  it("preserves all four Google Sheets write gates", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const sheets = new GoogleSheetsPortfolio({
      auth: { kind: "service-account", accessToken: "private-token" },
      config: { googleSheetsWriteEnabled: true },
      fetch: fetcher,
      isCurrentInteractionToken: () => true,
    });
    const connection = await connectTools({ sheets });
    connections.push(connection);

    const result = await connection.client.callTool({
      name: "finance_write_sheet",
      arguments: {
        spreadsheetId: "sheet-id", range: "A1", portfolio: { baseCurrency: "EUR", positions: [] },
        writeApproved: true, interactionToken: "current",
      },
    });

    expect(result.isError).toBe(true);
    expect(fetcher).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("private-token");
  });

  it.each([
    { spreadsheetId: "sheet-id", range: "A1", portfolio: { baseCurrency: "EUR", positions: [], unexpected: true }, writeApproved: true, interactionToken: "current" },
    { spreadsheetId: "sheet-id", range: "A1", portfolio: { baseCurrency: "EUR", positions: [{ symbol: "ABC", quantity: 1, currency: "USD", unexpected: true }] }, writeApproved: true, interactionToken: "current" },
    { spreadsheetId: "sheet-id", range: "A1", portfolio: { baseCurrency: "EUR", positions: [{ symbol: "ABC", quantity: 1, currency: "USD", costBasis: { amount: 10, currency: "USD", unexpected: true } }] }, writeApproved: true, interactionToken: "current" },
  ])("rejects unknown nested sheet-write portfolio fields", async (arguments_) => {
    const connection = await connectTools();
    connections.push(connection);

    const result = await connection.client.callTool({ name: "finance_write_sheet", arguments: arguments_ });

    expect(result.isError).toBe(true);
    expect(JSON.stringify(result)).toMatch(/unrecognized|invalid arguments/i);
  });
});
