#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_DIAGNOSTICS = 20;
const productReferences = [["Quant", "cept"].join(""), ["Fin", "cept"].join("")];
const privateKeyPattern = new RegExp(["-----BEGIN (?:RSA |OPENSSH )?", "PRIVATE KEY-----"].join(""), "u");
const absoluteUserPathPatterns = [
  new RegExp(["/", "Users/", "[^/\\s]+/"].join(""), "u"),
  new RegExp(["/", "home/", "[^/\\s]+/"].join(""), "u"),
  new RegExp(["[A-Za-z]:\\\\", "Users\\\\", "[^\\\\\\s]+\\\\"].join(""), "u"),
];
const commonTokenPatterns = [
  new RegExp(["gh", "[pousr]_[A-Za-z0-9]{36,}"].join(""), "u"),
  new RegExp(["github", "_pat_[A-Za-z0-9_]{50,}"].join(""), "u"),
  new RegExp(["(?:AK", "IA|ASIA)[0-9A-Z]{16}"].join(""), "u"),
  new RegExp(["xox", "[baprs]-[A-Za-z0-9-]{20,}"].join(""), "u"),
  new RegExp(["sk", "-[A-Za-z0-9]{20,}"].join(""), "u"),
  new RegExp(["AI", "za[0-9A-Za-z_-]{35}"].join(""), "u"),
  new RegExp(["npm", "_[A-Za-z0-9]{36,}"].join(""), "u"),
];

function parseRoot(argv) {
  if (argv.length === 0) return realpathSync(DEFAULT_ROOT);
  if (argv.length === 2 && argv[0] === "--root" && argv[1]) return realpathSync(resolve(argv[1]));
  throw new Error("Usage: check-public-tree.mjs [--root DIRECTORY]");
}

function isWithin(root, target) {
  const pathFromRoot = relative(root, target);
  return pathFromRoot === "" || (!pathFromRoot.startsWith(`..${sep}`) && pathFromRoot !== ".." && !isAbsolute(pathFromRoot));
}

function readJson(path, findings, label) {
  if (!existsSync(path)) {
    findings.push({ path: relative(findings.root, path), rule: `missing ${label}` });
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    findings.push({ path: relative(findings.root, path), rule: `invalid ${label}` });
    return undefined;
  }
}

function validateTarget({ root, base, target, sourcePath, label, findings, tracked, directory = false }) {
  if (typeof target !== "string" || target.length === 0) {
    findings.push({ path: sourcePath, rule: `missing ${label} reference` });
    return undefined;
  }
  const resolved = resolve(base, target);
  if (!isWithin(root, resolved)) {
    findings.push({ path: sourcePath, rule: `${label} target escapes repository` });
    return undefined;
  }
  if (!existsSync(resolved)) {
    findings.push({ path: relative(root, resolved), rule: `missing manifest target (${label})` });
    return undefined;
  }
  const stat = lstatSync(resolved);
  if ((directory && !stat.isDirectory()) || (!directory && !stat.isFile())) {
    findings.push({ path: relative(root, resolved), rule: `invalid manifest target (${label})` });
    return undefined;
  }
  if (!isWithin(root, realpathSync(resolved))) {
    findings.push({ path: sourcePath, rule: `${label} target escapes repository` });
    return undefined;
  }
  const relativeTarget = relative(root, resolved).split(sep).join("/");
  const isTracked = directory
    ? [...tracked].some((path) => path.startsWith(`${relativeTarget}/`))
    : tracked.has(relativeTarget);
  if (!isTracked) findings.push({ path: relativeTarget, rule: `untracked manifest target (${label})` });
  return resolved;
}

function validateManifests(root, tracked, findings) {
  findings.root = root;
  const marketplacePath = resolve(root, ".agents/plugins/marketplace.json");
  const marketplace = readJson(marketplacePath, findings, "marketplace manifest");
  if (!marketplace || !Array.isArray(marketplace.plugins) || marketplace.plugins.length === 0) {
    findings.push({ path: ".agents/plugins/marketplace.json", rule: "missing plugin manifest references" });
    return;
  }

  for (const entry of marketplace.plugins) {
    const pluginRoot = validateTarget({
      root,
      base: root,
      target: entry?.source?.path,
      sourcePath: ".agents/plugins/marketplace.json",
      label: "plugin",
      findings,
      tracked,
      directory: true,
    });
    if (!pluginRoot) continue;

    const pluginManifestPath = resolve(pluginRoot, ".codex-plugin/plugin.json");
    const pluginManifestRelative = relative(root, pluginManifestPath).split(sep).join("/");
    const pluginManifest = readJson(pluginManifestPath, findings, "plugin manifest");
    if (!pluginManifest) continue;

    validateTarget({
      root,
      base: pluginRoot,
      target: pluginManifest.skills,
      sourcePath: pluginManifestRelative,
      label: "skills",
      findings,
      tracked,
      directory: true,
    });
    const mcpManifestPath = validateTarget({
      root,
      base: pluginRoot,
      target: pluginManifest.mcpServers,
      sourcePath: pluginManifestRelative,
      label: "MCP manifest",
      findings,
      tracked,
    });
    if (!mcpManifestPath) continue;

    const mcpManifestRelative = relative(root, mcpManifestPath).split(sep).join("/");
    const mcpManifest = readJson(mcpManifestPath, findings, "MCP manifest");
    const servers = mcpManifest?.mcpServers;
    if (!servers || typeof servers !== "object" || Object.keys(servers).length === 0) {
      findings.push({ path: mcpManifestRelative, rule: "missing MCP server references" });
      continue;
    }

    let sawBuildOutput = false;
    for (const server of Object.values(servers)) {
      if (!Array.isArray(server?.args)) {
        findings.push({ path: mcpManifestRelative, rule: "missing MCP command arguments" });
        continue;
      }
      for (const argument of server.args) {
        if (typeof argument !== "string" || !argument.includes("${pluginDir}")) continue;
        const target = argument.replaceAll("${pluginDir}", pluginRoot);
        const manifestTarget = validateTarget({
          root,
          base: pluginRoot,
          target,
          sourcePath: mcpManifestRelative,
          label: "MCP command",
          findings,
          tracked,
        });
        if (argument.endsWith("/mcp-server/node/dist/index.js")) {
          sawBuildOutput = true;
          if (!manifestTarget) {
            findings.push({ path: relative(root, resolve(pluginRoot, "mcp-server/node/dist/index.js")), rule: "missing build output" });
          }
        }
      }
    }
    if (!sawBuildOutput) findings.push({ path: mcpManifestRelative, rule: "missing build output reference" });
  }
}

function scanTrackedFiles(root, tracked, findings) {
  for (const path of tracked) {
    const segments = path.split("/");
    const environmentName = segments.at(-1) ?? "";
    if (segments.some((segment) => [".superpowers", "superpowers", "internal"].includes(segment))) {
      findings.push({ path, rule: "internal path is tracked" });
    }
    if (/^\.env(?:\..+)?$/u.test(environmentName) && !/^\.env\.(?:example|sample|template)$/u.test(environmentName)) {
      findings.push({ path, rule: "real environment file is tracked" });
    }

    const filePath = resolve(root, path);
    if (!existsSync(filePath) || !lstatSync(filePath).isFile()) continue;
    const data = readFileSync(filePath);
    if (data.includes(0)) continue;
    const contents = data.toString("utf8");
    if (absoluteUserPathPatterns.some((pattern) => pattern.test(contents))) {
      findings.push({ path, rule: "absolute user path detected" });
    }
    if (productReferences.some((name) => contents.toLocaleLowerCase("en-US").includes(name.toLocaleLowerCase("en-US")))) {
      findings.push({ path, rule: "prohibited product reference detected" });
    }
    if (privateKeyPattern.test(contents)) findings.push({ path, rule: "private key detected" });
    if (commonTokenPatterns.some((pattern) => pattern.test(contents))) findings.push({ path, rule: "common access token detected" });
  }
}

function trackedFiles(root) {
  const output = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" });
  return new Set(output.split("\0").filter(Boolean));
}

function report(findings) {
  if (findings.length === 0) {
    process.stdout.write("Public tree check passed\n");
    return;
  }
  process.stderr.write(`Public tree check failed with ${findings.length} finding(s):\n`);
  for (const finding of findings.slice(0, MAX_DIAGNOSTICS)) {
    process.stderr.write(`- ${finding.path || "."}: ${finding.rule}\n`);
  }
  if (findings.length > MAX_DIAGNOSTICS) {
    process.stderr.write(`- ${findings.length - MAX_DIAGNOSTICS} additional finding(s) omitted\n`);
  }
  process.exitCode = 1;
}

try {
  const root = parseRoot(process.argv.slice(2));
  const tracked = trackedFiles(root);
  const findings = [];
  scanTrackedFiles(root, tracked, findings);
  validateManifests(root, tracked, findings);
  report(findings);
} catch {
  process.stderr.write("Public tree check failed: unable to inspect repository\n");
  process.exitCode = 1;
}
