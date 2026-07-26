#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_DIAGNOSTICS = 20;
const MAX_DIAGNOSTIC_BYTES = 4096;
const MAX_PATH_BYTES = 240;
const REGULAR_MODES = new Set(["100644", "100755"]);
const productReferences = [["Quant", "cept"].join(""), ["Fin", "cept"].join("")];
const privateKeyPattern = new RegExp(["-----BEGIN (?:(?:RSA|OPENSSH|EC|DSA) )?", "PRIVATE KEY-----"].join(""), "u");
const absoluteUserPathPatterns = [
  new RegExp(["/", "Users/", "[^/\\s<>]+"].join(""), "iu"),
  new RegExp(["/", "home/", "[^/\\s<>]+"].join(""), "iu"),
  new RegExp(["[A-Za-z]:[\\\\/]+", "Users[\\\\/]+", "[^\\\\/\\s<>]+"].join(""), "iu"),
];
const commonTokenPatterns = [
  new RegExp(["gh", "[pousr]_[A-Za-z0-9]{36,}"].join(""), "u"),
  new RegExp(["github", "_pat_[A-Za-z0-9_]{50,}"].join(""), "u"),
  new RegExp(["(?:AK", "IA|ASIA)[0-9A-Z]{16}"].join(""), "u"),
  new RegExp(["xox", "[baprs]-[A-Za-z0-9-]{20,}"].join(""), "u"),
  new RegExp(["sk", "-[A-Za-z0-9]{20,}"].join(""), "u"),
  new RegExp(["sk", "-proj-[A-Za-z0-9_-]{20,}"].join(""), "u"),
  new RegExp(["sk", "_live_[A-Za-z0-9_-]{20,}"].join(""), "u"),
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

function isTrackedRegular(tracked, path) {
  return REGULAR_MODES.has(tracked.get(path)?.mode);
}

function requireTrackedRegular(root, tracked, path, findings) {
  const target = resolve(root, path);
  if (!isTrackedRegular(tracked, path) || !existsSync(target) || !lstatSync(target).isFile()) {
    findings.push({ path, rule: "required manifest is not a tracked regular file" });
    return false;
  }
  return true;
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
    ? [...tracked.keys()].some((path) => path.startsWith(`${relativeTarget}/`) && isTrackedRegular(tracked, path))
    : isTrackedRegular(tracked, relativeTarget);
  if (!isTracked) findings.push({ path: relativeTarget, rule: `untracked manifest target (${label})` });
  return resolved;
}

function validateManifests(root, tracked, findings) {
  findings.root = root;
  const marketplaceRelative = ".agents/plugins/marketplace.json";
  const marketplacePath = resolve(root, marketplaceRelative);
  if (!requireTrackedRegular(root, tracked, marketplaceRelative, findings)) return;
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
    if (!requireTrackedRegular(root, tracked, pluginManifestRelative, findings)) continue;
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
      const serverCwd = validateTarget({
        root,
        base: pluginRoot,
        target: server.cwd,
        sourcePath: mcpManifestRelative,
        label: "MCP working directory",
        findings,
        tracked,
        directory: true,
      });
      if (!serverCwd) continue;
      for (const argument of server.args) {
        if (typeof argument !== "string" || argument.length === 0) continue;
        if (argument.includes("${") || isAbsolute(argument)) {
          findings.push({ path: mcpManifestRelative, rule: "MCP command target must be a resolved relative path" });
          continue;
        }
        const manifestTarget = validateTarget({
          root,
          base: serverCwd,
          target: argument,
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

function decodedContents(data) {
  const contents = [data.toString("utf8"), data.toString("latin1")];
  if (data.byteLength >= 2) {
    const evenLength = data.byteLength - (data.byteLength % 2);
    const littleEndian = data.subarray(0, evenLength);
    contents.push(littleEndian.toString("utf16le"));
    const bigEndian = Buffer.from(littleEndian);
    bigEndian.swap16();
    contents.push(bigEndian.toString("utf16le"));
  }
  return contents;
}

function scanTrackedFiles(root, tracked, findings) {
  for (const [path, entry] of tracked) {
    if (entry.mode === "120000") {
      findings.push({ path, rule: "symbolic link is tracked" });
      continue;
    }
    if (entry.mode === "160000") {
      findings.push({ path, rule: "gitlink is tracked" });
      continue;
    }
    if (!REGULAR_MODES.has(entry.mode)) {
      findings.push({ path, rule: "unsupported Git index mode is tracked" });
      continue;
    }
    const segments = path.split("/");
    const environmentName = segments.at(-1) ?? "";
    if (segments.some((segment) => [".superpowers", "superpowers", "internal"].includes(segment))) {
      findings.push({ path, rule: "internal path is tracked" });
    }
    if (/^\.env(?:\..+)?$/u.test(environmentName) && !/^\.env\.(?:example|sample|template)$/u.test(environmentName)) {
      findings.push({ path, rule: "real environment file is tracked" });
    }

    const filePath = resolve(root, path);
    if (!existsSync(filePath) || !lstatSync(filePath).isFile()) {
      findings.push({ path, rule: "tracked regular file is missing" });
      continue;
    }
    const data = readFileSync(filePath);
    const candidates = decodedContents(data);
    if (candidates.some((contents) => absoluteUserPathPatterns.some((pattern) => pattern.test(contents)))) {
      findings.push({ path, rule: "absolute user path detected" });
    }
    if (candidates.some((contents) => productReferences.some((name) => contents.toLocaleLowerCase("en-US").includes(name.toLocaleLowerCase("en-US"))))) {
      findings.push({ path, rule: "prohibited product reference detected" });
    }
    if (candidates.some((contents) => privateKeyPattern.test(contents))) findings.push({ path, rule: "private key detected" });
    if (candidates.some((contents) => commonTokenPatterns.some((pattern) => pattern.test(contents)))) {
      findings.push({ path, rule: "common access token detected" });
    }
  }
}

function trackedFiles(root) {
  const output = execFileSync("git", ["ls-files", "--stage", "-z"], { cwd: root, encoding: "utf8" });
  const tracked = new Map();
  for (const record of output.split("\0").filter(Boolean)) {
    const separator = record.indexOf("\t");
    if (separator < 0) throw new Error("Invalid Git index entry");
    const [mode, objectId, stage] = record.slice(0, separator).split(" ");
    const path = record.slice(separator + 1);
    tracked.set(path, { mode, objectId, stage });
  }
  return tracked;
}

function truncateUtf8(value, maximumBytes) {
  const bytes = Buffer.from(value, "utf8");
  if (bytes.byteLength <= maximumBytes) return value;
  return `${bytes.subarray(0, Math.max(0, maximumBytes - 3)).toString("utf8").replace(/\uFFFD+$/u, "")}...`;
}

function safeDiagnosticPath(path) {
  if (privateKeyPattern.test(path) || commonTokenPatterns.some((pattern) => pattern.test(path))) return "[redacted-path]";
  const escaped = String(path || ".").replace(/[\u0000-\u001f\u007f-\u009f]/gu, (character) => (
    `\\x${character.codePointAt(0).toString(16).padStart(2, "0")}`
  ));
  return truncateUtf8(escaped, MAX_PATH_BYTES);
}

function report(findings) {
  if (findings.length === 0) {
    process.stdout.write("Public tree check passed\n");
    return;
  }
  let output = `Public tree check failed with ${findings.length} finding(s):\n`;
  let displayed = 0;
  for (const finding of findings.slice(0, MAX_DIAGNOSTICS)) {
    const line = `- ${safeDiagnosticPath(finding.path)}: ${finding.rule}\n`;
    if (Buffer.byteLength(output + line, "utf8") > MAX_DIAGNOSTIC_BYTES - 96) break;
    output += line;
    displayed += 1;
  }
  if (findings.length > displayed) {
    output += `- ${findings.length - displayed} additional finding(s) omitted\n`;
  }
  process.stderr.write(truncateUtf8(output, MAX_DIAGNOSTIC_BYTES));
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
