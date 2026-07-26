import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export type FixtureFetch = typeof fetch & { calls: Array<{ input: string; init?: RequestInit }> };

type StoredFixture = {
  body: unknown;
  metadata: {
    officialDocumentation: string;
    retrievedAt: string;
  };
};

export function readFixture(name: string): StoredFixture {
  const path = fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));
  return JSON.parse(readFileSync(path, "utf8")) as StoredFixture;
}

export function fixtureFetch(routes: Record<string, string>): FixtureFetch {
  const calls: FixtureFetch["calls"] = [];
  const implementation = async (input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    calls.push({ input: url, init });
    const route = Object.entries(routes).find(([fragment]) => url.includes(fragment));
    if (route === undefined) {
      return new Response("fixture route not found", { status: 404 });
    }

    const fixture = readFixture(route[1]);
    const body = typeof fixture.body === "string" ? fixture.body : JSON.stringify(fixture.body);
    return new Response(body, {
      headers: { "content-type": typeof fixture.body === "string" ? "text/csv" : "application/json" },
      status: 200,
    });
  };

  return Object.assign(implementation, { calls }) as FixtureFetch;
}
