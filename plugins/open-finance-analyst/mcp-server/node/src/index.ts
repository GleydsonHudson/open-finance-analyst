import { spawnSync } from "node:child_process";

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { defaultCacheDirectory } from "./cache.js";
import { loadConfig } from "./config.js";
import { createFinanceServer } from "./server.js";

function pythonIsAvailable(): boolean {
  return ["python3", "python"].some(
    (command) => spawnSync(command, ["--version"], { stdio: "ignore" }).status === 0,
  );
}

async function main(): Promise<void> {
  const config = loadConfig();
  const cachePath = defaultCacheDirectory();
  const server = createFinanceServer({ cachePath, config, pythonAvailable: pythonIsAvailable });

  await server.connect(new StdioServerTransport());
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Open Finance Analyst MCP server failed to start";
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
