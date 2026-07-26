import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

import { parsePortfolioNumber } from "./csv.js";

export type PdfPositionCandidate = {
  page: number;
  rawLabel: string;
  symbol?: string;
  quantity?: number;
  currency?: string;
  confidence: number;
  warnings: string[];
};

export type PdfCandidateExtraction = {
  candidates: PdfPositionCandidate[];
  warnings: string[];
};

export async function extractPdfCandidates(input: Uint8Array): Promise<PdfCandidateExtraction> {
  if (input.byteLength > 10 * 1024 * 1024) throw new Error("PDF portfolio exceeds the 10 MiB limit");
  const document = await getDocument({ data: new Uint8Array(input), disableFontFace: true, useSystemFonts: true }).promise;
  const candidates: PdfPositionCandidate[] = [];
  try {
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.flatMap((item) => "str" in item ? [item.str] : []).join(" ").replace(/\s+/g, " ").trim();
      const match = /^([A-Z][A-Z0-9.-]{0,31})\s+([^\s]+)\s+([A-Z]{3})$/.exec(text);
      if (!match) continue;
      const [, symbol, rawQuantity, currency] = match;
      try {
        candidates.push({
          page: pageNumber,
          rawLabel: text,
          symbol,
          quantity: parsePortfolioNumber(rawQuantity, "PDF quantity"),
          currency,
          confidence: 0.9,
          warnings: [],
        });
      } catch {
        candidates.push({
          page: pageNumber,
          rawLabel: text,
          symbol,
          currency,
          confidence: 0.35,
          warnings: ["Ambiguous quantity; manual confirmation required"],
        });
      }
    }
  } finally {
    await document.destroy();
  }
  return { candidates, warnings: ["PDF candidates require manual confirmation before portfolio import"] };
}
