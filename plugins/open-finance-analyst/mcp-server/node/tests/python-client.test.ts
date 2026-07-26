import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import { PythonAnalyticsClient } from "../src/python-client.js";


const clients: PythonAnalyticsClient[] = [];
const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { force: true, recursive: true })));
});

function createClient(script: string, timeoutMs = 500): PythonAnalyticsClient {
  const client = new PythonAnalyticsClient({
    command: process.execPath,
    args: ["-e", script],
    timeoutMs,
  });
  clients.push(client);
  return client;
}

describe("PythonAnalyticsClient", () => {
  it("starts the worker lazily and correlates a successful response", async () => {
    const directory = await mkdtemp(join(tmpdir(), "open-finance-python-client-"));
    temporaryDirectories.push(directory);
    const marker = join(directory, "started");
    const script = `
      const fs = require("node:fs");
      const readline = require("node:readline");
      fs.writeFileSync(${JSON.stringify(marker)}, "started");
      const lines = readline.createInterface({ input: process.stdin });
      lines.on("line", (line) => {
        const request = JSON.parse(line);
        process.stdout.write(JSON.stringify({ id: request.id, ok: true, result: { python: true } }) + "\\n");
      });
    `;
    const client = createClient(script);

    await expect(stat(marker)).rejects.toMatchObject({ code: "ENOENT" });
    const response = await client.call("health", {});

    expect(response).toMatchObject({ ok: true, result: { python: true } });
    expect(await readFile(marker, "utf8")).toBe("started");
  });

  it("includes a unique id and a future deadline in every request", async () => {
    const script = `
      const readline = require("node:readline");
      const lines = readline.createInterface({ input: process.stdin });
      lines.on("line", (line) => {
        const request = JSON.parse(line);
        process.stdout.write(JSON.stringify({ id: request.id, ok: true, result: request }) + "\\n");
      });
    `;
    const client = createClient(script);
    const before = Date.now();

    const first = await client.call("health", {});
    const second = await client.call("health", {});

    expect(first.ok && first.result).toMatchObject({ method: "health", params: {} });
    expect(second.ok && second.result).toMatchObject({ method: "health", params: {} });
    if (!first.ok || !second.ok) throw new Error("expected successful responses");
    const firstRequest = first.result as { deadlineMs: number; id: string };
    const secondRequest = second.result as { deadlineMs: number; id: string };
    expect(firstRequest.id).not.toBe(secondRequest.id);
    expect(firstRequest.deadlineMs).toBeGreaterThan(before);
  });

  it("returns PYTHON_UNAVAILABLE when the executable cannot start", async () => {
    const client = new PythonAnalyticsClient({
      command: join(tmpdir(), "open-finance-python-does-not-exist"),
      timeoutMs: 100,
    });
    clients.push(client);

    const response = await client.call("health", {});

    expect(response).toEqual({
      id: expect.any(String),
      ok: false,
      error: {
        code: "PYTHON_UNAVAILABLE",
        message: "Python analytics worker is unavailable",
      },
    });
  });

  it("times out an unresponsive worker and kills only its spawned child", async () => {
    const client = createClient("setInterval(() => {}, 1000);", 50);

    const response = await client.call("health", {});

    expect(response).toEqual({
      id: expect.any(String),
      ok: false,
      error: {
        code: "PYTHON_TIMEOUT",
        message: "Python analytics worker timed out",
      },
    });
  });

  it("ignores delayed callbacks from a timed-out worker after an immediate restart", async () => {
    const directory = await mkdtemp(join(tmpdir(), "open-finance-python-generation-"));
    temporaryDirectories.push(directory);
    const counter = join(directory, "worker-count");
    const script = `
      const fs = require("node:fs");
      const readline = require("node:readline");
      const counter = ${JSON.stringify(counter)};
      const generation = fs.existsSync(counter) ? Number(fs.readFileSync(counter, "utf8")) + 1 : 1;
      fs.writeFileSync(counter, String(generation));
      if (generation === 1) {
        process.on("SIGTERM", () => setTimeout(() => process.exit(0), 30));
        setInterval(() => {}, 1000);
      } else {
        const lines = readline.createInterface({ input: process.stdin });
        lines.on("line", (line) => {
          const request = JSON.parse(line);
          setTimeout(() => {
            process.stdout.write(JSON.stringify({ id: request.id, ok: true, result: { generation } }) + "\\n");
          }, 70);
        });
      }
    `;
    const client = createClient(script, 250);

    const timedOut = await client.call("health", {});
    const restarted = await client.call("health", {});

    expect(timedOut).toMatchObject({ ok: false, error: { code: "PYTHON_TIMEOUT" } });
    expect(restarted).toMatchObject({ ok: true, result: { generation: 2 } });
  });

  it("rejects non-finite request values before starting Python", async () => {
    const client = createClient("setInterval(() => {}, 1000);");

    const response = await client.call("health", { ratio: Number.NaN });

    expect(response).toEqual({
      id: expect.any(String),
      ok: false,
      error: {
        code: "INVALID_REQUEST",
        message: "Python analytics request is invalid",
      },
    });
  });

  it("bounds worker output and redacts malformed protocol details", async () => {
    const script = `process.stdin.once("data", () => process.stdout.write("x".repeat(70000) + "\\n"));`;
    const client = createClient(script);

    const response = await client.call("health", {});

    expect(response).toEqual({
      id: expect.any(String),
      ok: false,
      error: {
        code: "PYTHON_PROTOCOL_ERROR",
        message: "Python analytics worker returned an invalid response",
      },
    });
  });
});

describe("setup-python", () => {
  it("describes the isolated target and pinned packages without approval or side effects", async () => {
    const directory = await mkdtemp(join(tmpdir(), "open-finance-python-setup-"));
    temporaryDirectories.push(directory);
    const target = join(directory, "venv");
    const script = resolve(dirname(fileURLToPath(import.meta.url)), "../../../scripts/setup-python.mjs");

    const completed = spawnSync(process.execPath, [script, "--venv", target], { encoding: "utf8" });

    expect(completed.status).not.toBe(0);
    expect(completed.stdout).toContain(target);
    expect(completed.stdout).toContain("pytest==");
    expect(completed.stderr).toContain("--approve");
    await expect(stat(target)).rejects.toMatchObject({ code: "ENOENT" });
  });
});
