import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";


const pluginRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pythonRoot = resolve(pluginRoot, "mcp-server/python");
const lockPath = resolve(pythonRoot, "requirements.lock");

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function parseArguments(argv) {
  const parsed = {
    approve: false,
    python: process.platform === "win32" ? "python" : "python3",
    venv: resolve(pythonRoot, ".venv"),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--approve") {
      parsed.approve = true;
    } else if (argument === "--python" || argument === "--venv") {
      const value = argv[index + 1];
      if (!value) throw new Error(`${argument} requires a value`);
      parsed[argument.slice(2)] = argument === "--venv" ? resolve(value) : value;
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  return parsed;
}

let options;
try {
  options = parseArguments(process.argv.slice(2));
} catch (error) {
  fail(error instanceof Error ? error.message : "Invalid setup arguments");
  options = undefined;
}

if (options) {
  const major = Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
  if (major < 18) {
    fail("Node.js 18 or newer is required");
  } else {
    const pinnedPackages = readFileSync(lockPath, "utf8")
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));

    console.log("Optional Python analytics environment");
    console.log(`Python command: ${options.python}`);
    console.log(`Target virtual environment: ${options.venv}`);
    console.log("Pinned packages:");
    for (const packageRequirement of pinnedPackages) console.log(`  ${packageRequirement}`);

    if (!options.approve) {
      fail("No changes made. Re-run with --approve to create this isolated environment.");
    } else {
      const create = spawnSync(options.python, ["-m", "venv", options.venv], { stdio: "inherit" });
      if (create.status !== 0) {
        fail("Could not create the isolated Python environment");
      } else {
        const environmentPython = resolve(
          options.venv,
          process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
        );
        const installPinned = spawnSync(
          environmentPython,
          ["-m", "pip", "install", "--requirement", lockPath],
          { stdio: "inherit" },
        );
        if (installPinned.status !== 0) {
          fail("Could not install the pinned Python environment");
        } else {
          const installWorker = spawnSync(
            environmentPython,
            ["-m", "pip", "install", "--no-deps", "--no-build-isolation", pythonRoot],
            { stdio: "inherit" },
          );
          if (installWorker.status !== 0) fail("Could not install the Python analytics worker");
        }
      }
    }
  }
}
