import { createCacheKey } from "../cache.js";
import { ProviderError, type ToolEnvelope } from "../contracts.js";
import { HttpClient, isoNow, type FetchLike, type ProviderCache, withCache } from "./http.js";

// Official CKAN action API and Tesouro Direto resource verified 2026-07-26:
// https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=taxas-dos-titulos-ofertados-pelo-tesouro-direto
const PACKAGE_URL = "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=taxas-dos-titulos-ofertados-pelo-tesouro-direto";
const CACHE_TTL_MS = 15 * 60_000;

type CkanResource = { format: string; last_modified?: string; state: string; url: string };
type CkanResponse = { result: { metadata_modified?: string; resources: CkanResource[] }; success: boolean };
export type BrazilTreasuryBond = {
  baseDate: string;
  buyPrice: number | null;
  buyRate: number | null;
  maturityDate: string;
  name: string;
  sellPrice: number | null;
  sellRate: number | null;
};

function isoBrazilDate(value: string): string {
  const [day, month, year] = value.split("/");
  if (day === undefined || month === undefined || year === undefined) {
    throw new ProviderError({ provider: "brazil-treasury", code: "invalid_response", retryable: false });
  }
  return `${year}-${month}-${day}`;
}

function localizedNumber(value: string): number | null {
  if (value.trim() === "") return null;
  const parsed = Number(value.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

function parseBonds(csv: string): BrazilTreasuryBond[] {
  const lines = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  const headers = (lines.shift() ?? "").split(";").map((header) => header.trim());
  const index = (name: string) => headers.indexOf(name);
  const required = ["Tipo Titulo", "Data Vencimento", "Data Base"];
  if (required.some((name) => index(name) < 0)) {
    throw new ProviderError({ provider: "brazil-treasury", code: "invalid_response", retryable: false });
  }
  return lines.filter(Boolean).map((line) => {
    const columns = line.split(";").map((column) => column.trim().replace(/^"|"$/g, ""));
    return {
      baseDate: isoBrazilDate(columns[index("Data Base")] ?? ""),
      buyPrice: localizedNumber(columns[index("PU Compra Manha")] ?? ""),
      buyRate: localizedNumber(columns[index("Taxa Compra Manha")] ?? ""),
      maturityDate: isoBrazilDate(columns[index("Data Vencimento")] ?? ""),
      name: columns[index("Tipo Titulo")] ?? "",
      sellPrice: localizedNumber(columns[index("PU Venda Manha")] ?? ""),
      sellRate: localizedNumber(columns[index("Taxa Venda Manha")] ?? ""),
    };
  });
}

export class BrazilTreasuryProvider {
  readonly #cache: ProviderCache;
  readonly #http: HttpClient;

  constructor(fetch: FetchLike, cache: ProviderCache) {
    this.#cache = cache;
    this.#http = new HttpClient({ fetch, maxResponseBytes: 20 * 1024 * 1024, provider: "brazil-treasury" });
  }

  getBonds(): Promise<ToolEnvelope<{ bonds: BrazilTreasuryBond[] }>> {
    const key = createCacheKey("brazil-treasury", "/tesouro-direto/rates", {});
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const metadata = await this.#http.getJson<CkanResponse>(PACKAGE_URL);
      const resource = metadata.result.resources.find(
        ({ format, state }) => format.toUpperCase() === "CSV" && state === "active",
      );
      if (!metadata.success || resource === undefined) {
        throw new ProviderError({ provider: "brazil-treasury", code: "resource_unavailable", retryable: false });
      }
      const csv = await this.#http.getText(resource.url);
      const bonds = parseBonds(csv);
      const retrievedAt = isoNow();
      return {
        data: { bonds },
        quality: "verified",
        retrievedAt,
        sources: [
          { provider: "brazil-treasury", retrievedAt, url: PACKAGE_URL, asOf: metadata.result.metadata_modified },
          { provider: "brazil-treasury", retrievedAt, url: resource.url, asOf: resource.last_modified },
        ],
        warnings: [],
      };
    });
  }
}
