import readXlsxFile from "read-excel-file/node";
import type { Portfolio } from "../contracts.js";
import { parsePortfolioRows, type PortfolioImportOptions } from "./csv.js";

export async function parseXlsxPortfolio(input: Uint8Array, options: PortfolioImportOptions): Promise<Portfolio> {
  if (input.byteLength > 10 * 1024 * 1024) throw new Error("XLSX portfolio exceeds the 10 MiB limit");
  return parsePortfolioRows(await readXlsxFile(Buffer.from(input)), options);
}
