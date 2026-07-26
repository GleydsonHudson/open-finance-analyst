import { PortfolioSchema, PositionSchema, type Portfolio, type Position } from "../contracts.js";

export type PortfolioImportOptions = { baseCurrency: string; taxResidence?: string };
type Cell = string | number | boolean | Date | typeof Date | null;
type Field = "symbol" | "quantity" | "currency" | "costBasisAmount" | "costBasisCurrency";

const ALIASES: Record<Field, readonly string[]> = {
  symbol: ["symbol", "ticker", "asset", "ativo", "titolo"],
  quantity: ["quantity", "qty", "shares", "quantidade", "quantita"],
  currency: ["currency", "ccy", "moeda", "valuta"],
  costBasisAmount: ["cost basis", "costbasis", "cost basis amount", "average price", "avg price", "preco medio", "prezzo medio"],
  costBasisCurrency: ["cost basis currency", "costbasiscurrency", "cost currency", "moeda do custo", "valuta di carico"],
};

function normalize(value: Cell): string {
  return String(value ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

export function parsePortfolioNumber(value: Cell, label: string): number {
  if (typeof value === "number") {
    if (Number.isFinite(value)) return value;
    throw new Error(`${label} must be finite`);
  }
  const raw = String(value ?? "").trim().replace(/\s+/g, "");
  if (!/^[+-]?\d+(?:[.,]\d+)*$/.test(raw)) throw new Error(`${label} is not a valid number`);
  const commas = (raw.match(/,/g) ?? []).length;
  const dots = (raw.match(/\./g) ?? []).length;
  if (commas && dots) {
    if (/^[+-]?\d{1,3}(?:,\d{3})+\.\d+$/.test(raw)) return Number(raw.replace(/,/g, ""));
    if (/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(raw)) return Number(raw.replace(/\./g, "").replace(",", "."));
    throw new Error(`${label} has an ambiguous number format`);
  }
  const separator = commas ? "," : dots ? "." : undefined;
  if (separator) {
    if ((separator === "," ? commas : dots) !== 1 || raw.length - raw.lastIndexOf(separator) - 1 === 3) {
      throw new Error(`${label} has an ambiguous number format`);
    }
  }
  const result = Number(raw.replace(",", "."));
  if (!Number.isFinite(result)) throw new Error(`${label} must be finite`);
  return result;
}

export function parsePortfolioRows(rows: readonly (readonly Cell[])[], options: PortfolioImportOptions): Portfolio {
  if (!rows[0]) throw new Error("Portfolio import requires a header row");
  const columns = new Map<Field, number>();
  rows[0].forEach((header, index) => {
    const field = (Object.keys(ALIASES) as Field[]).find((candidate) => ALIASES[candidate].includes(normalize(header)));
    if (!field) return;
    if (columns.has(field)) throw new Error(`Multiple columns map to ${field}`);
    columns.set(field, index);
  });
  for (const field of ["symbol", "quantity", "currency"] as const) {
    if (!columns.has(field)) throw new Error(`Portfolio import requires a ${field} column`);
  }
  const positions: Position[] = [];
  rows.slice(1).forEach((row, offset) => {
    if (row.every((cell) => cell === null || String(cell).trim() === "")) return;
    const read = (field: Field): Cell => row[columns.get(field) ?? -1] ?? null;
    const symbol = String(read("symbol")).trim();
    const currency = String(read("currency")).trim().toUpperCase();
    if (!symbol || !currency) throw new Error(`Portfolio row ${offset + 2} has empty required text`);
    const position: Position = {
      symbol,
      quantity: parsePortfolioNumber(read("quantity"), `Portfolio row ${offset + 2} quantity`),
      currency,
    };
    const cost = read("costBasisAmount");
    if (cost !== null && String(cost).trim() !== "") {
      position.costBasis = {
        amount: parsePortfolioNumber(cost, `Portfolio row ${offset + 2} cost basis`),
        currency: String(read("costBasisCurrency") || currency).trim().toUpperCase(),
      };
    }
    positions.push(PositionSchema.parse(position));
  });
  return PortfolioSchema.parse({ ...options, positions });
}

function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (first.match(/;/g) ?? []).length > (first.match(/,/g) ?? []).length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "";
  let state: "unquoted" | "quoted" | "after-quote" = "unquoted";
  for (let index = 0; index <= text.length; index += 1) {
    const char = text[index];
    if (state === "quoted") {
      if (char === undefined) throw new Error("CSV contains an unterminated quote");
      if (char === '"') state = "after-quote";
      else cell += char;
      continue;
    }
    if (state === "after-quote" && char === '"') {
      cell += '"';
      state = "quoted";
      continue;
    }
    if (char === '"') {
      if (state !== "unquoted" || cell !== "") throw new Error("CSV contains malformed quote placement");
      state = "quoted";
      continue;
    }
    const boundary = char === delimiter || char === "\n" || char === "\r" || char === undefined;
    if (state === "after-quote" && !boundary) throw new Error("CSV contains text after a closing quote");
    if (!boundary) {
      cell += char;
      continue;
    }
    row.push(cell); cell = ""; state = "unquoted";
    if (char === delimiter) continue;
    if (char === "\r" && text[index + 1] === "\n") index += 1;
    rows.push(row); row = [];
  }
  return rows;
}

export function parseCsvPortfolio(input: string | Uint8Array, options: PortfolioImportOptions): Portfolio {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  if (bytes.byteLength > 10 * 1024 * 1024) throw new Error("CSV portfolio exceeds the 10 MiB limit");
  const text = typeof input === "string" ? input : new TextDecoder("utf-8", { fatal: true }).decode(input);
  return parsePortfolioRows(parseCsv(text.replace(/^\uFEFF/, "")), options);
}
