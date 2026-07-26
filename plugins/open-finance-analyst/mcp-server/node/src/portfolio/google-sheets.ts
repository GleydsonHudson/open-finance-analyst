import { z } from "zod";

import type { AppConfig } from "../config.js";
import { PortfolioSchema, type Portfolio } from "../contracts.js";
import { readBoundedResponseBody, type FetchLike } from "../providers/http.js";
import { parsePortfolioRows } from "./csv.js";

export type GoogleAuth =
  | { kind: "oauth"; accessToken: string }
  | { kind: "service-account"; accessToken: string };

export type SheetReadInput = {
  spreadsheetId: string;
  range: string;
  baseCurrency: string;
  taxResidence?: string;
};

export type SheetWriteInput = { spreadsheetId: string; range: string; portfolio: Portfolio };
export type SheetWriteApproval = { writeApproved: boolean; interactionToken?: string };

type GoogleSheetsOptions = {
  auth: GoogleAuth;
  config: Pick<AppConfig, "googleSheetsWriteEnabled">;
  fetch: FetchLike;
  isCurrentInteractionToken: (token: string) => boolean;
  timeoutMs?: number;
};

const MAX_RESPONSE_BYTES = 10 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 10_000;
const ValuesSchema = z.object({ values: z.array(z.array(z.union([z.string(), z.number(), z.boolean(), z.null()]))) });
const UpdateSchema = z.object({ updatedRows: z.number().int().nonnegative().default(0) });

export class GoogleSheetsPortfolio {
  readonly #auth: GoogleAuth;
  readonly #config: Pick<AppConfig, "googleSheetsWriteEnabled">;
  readonly #fetch: FetchLike;
  readonly #isCurrentInteractionToken: (token: string) => boolean;
  readonly #timeoutMs: number;

  constructor(options: GoogleSheetsOptions) {
    this.#auth = options.auth;
    this.#config = options.config;
    this.#fetch = options.fetch;
    this.#isCurrentInteractionToken = options.isCurrentInteractionToken;
    this.#timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async readPositions(input: SheetReadInput): Promise<Portfolio> {
    const payload = ValuesSchema.parse(await this.request(input.spreadsheetId, input.range, "GET"));
    return parsePortfolioRows(payload.values, {
      baseCurrency: input.baseCurrency,
      ...(input.taxResidence ? { taxResidence: input.taxResidence } : {}),
    });
  }

  async writePositions(input: SheetWriteInput, approval: SheetWriteApproval): Promise<{ updatedRows: number }> {
    if (!approval.writeApproved) throw new Error("Google Sheets write approval is required");
    if (!this.#config.googleSheetsWriteEnabled) throw new Error("Google Sheets writes are disabled");
    if (this.#auth.kind !== "oauth") throw new Error("Google Sheets writes require OAuth");
    if (!approval.interactionToken || !this.#isCurrentInteractionToken(approval.interactionToken)) {
      throw new Error("Current interaction confirmation is required");
    }
    const portfolio = PortfolioSchema.parse(input.portfolio);
    const values: Array<Array<string | number>> = [["symbol", "quantity", "currency", "costBasis", "costBasisCurrency"]];
    for (const position of portfolio.positions) {
      values.push([
        position.symbol,
        position.quantity,
        position.currency,
        position.costBasis?.amount ?? "",
        position.costBasis?.currency ?? "",
      ]);
    }
    return UpdateSchema.parse(await this.request(input.spreadsheetId, input.range, "PUT", {
      majorDimension: "ROWS",
      values,
    }));
  }

  private async request(spreadsheetId: string, range: string, method: "GET" | "PUT", body?: unknown): Promise<unknown> {
    if (!spreadsheetId || !range) throw new Error("Spreadsheet id and range are required");
    const query = method === "GET" ? "majorDimension=ROWS" : "valueInputOption=RAW";
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?${query}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.#timeoutMs);
    try {
      const response = await this.#fetch(url, {
        method,
        headers: {
          authorization: `Bearer ${this.#auth.accessToken}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        signal: controller.signal,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error("Google Sheets request failed");
      }
      const declaredLength = Number(response.headers.get("content-length"));
      if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
        await response.body?.cancel();
        throw new Error("Google Sheets response exceeds the 10 MiB limit");
      }
      const text = await readBoundedResponseBody(response, {
        maxResponseBytes: MAX_RESPONSE_BYTES,
        responseTooLargeError: () => new Error("Google Sheets response exceeds the 10 MiB limit"),
        signal: controller.signal,
        timeoutError: () => new Error("Google Sheets request timed out"),
      });
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new Error("Google Sheets returned invalid JSON");
      }
    } catch (cause) {
      if (controller.signal.aborted) throw new Error("Google Sheets request timed out", { cause });
      throw cause;
    } finally {
      clearTimeout(timeout);
    }
  }
}
