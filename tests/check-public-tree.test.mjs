import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const scanner = join(repositoryRoot, "scripts", "check-public-tree.mjs");
const temporaryRoots = [];

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

async function write(root, path, contents) {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents, "utf8");
}

async function writeBytes(root, path, contents) {
  const target = join(root, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
}

async function makeValidPublicTree() {
  const root = await mkdtemp(join(tmpdir(), "public-tree-test-"));
  temporaryRoots.push(root);
  await write(root, ".agents/plugins/marketplace.json", JSON.stringify({
    name: "sample",
    plugins: [{ name: "sample", source: { source: "local", path: "./plugins/sample" } }],
  }));
  await write(root, "plugins/sample/.codex-plugin/plugin.json", JSON.stringify({
    name: "sample",
    skills: "./skills/",
    mcpServers: "./.mcp.json",
  }));
  await write(root, "plugins/sample/.mcp.json", JSON.stringify({
    mcpServers: { sample: { command: "node", args: ["${pluginDir}/mcp-server/node/dist/index.js"] } },
  }));
  await write(root, "plugins/sample/skills/example/SKILL.md", "---\nname: example\n---\nSafe fixture.\n");
  await write(root, "plugins/sample/mcp-server/node/dist/index.js", "process.exitCode = 0;\n");
  await write(root, ".env.example", "EXAMPLE_API_KEY=\n");
  execFileSync("git", ["init", "--quiet"], { cwd: root });
  execFileSync("git", ["add", "."], { cwd: root });
  return root;
}

function scan(root) {
  return spawnSync(process.execPath, [scanner, "--root", root], { encoding: "utf8" });
}

test("accepts a complete, sanitized tracked public tree", async () => {
  const root = await makeValidPublicTree();
  const result = scan(root);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Public tree check passed/u);
});

test("rejects tracked internal planning and real environment files", async () => {
  const root = await makeValidPublicTree();
  await write(root, ".superpowers/notes.md", "private plan\n");
  await write(root, "docs/internal/release.md", "private release notes\n");
  await write(root, ".env.local", "SAFE_NAME=\n");
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /internal path/u);
  assert.match(result.stderr, /real environment file/u);
});

test("rejects a tracked superpowers documentation subtree", async () => {
  const root = await makeValidPublicTree();
  await write(root, "docs/superpowers/plan.md", "private plan\n");
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /internal path/u);
});

test("rejects absolute user paths and prohibited product references", async () => {
  const root = await makeValidPublicTree();
  const prohibitedName = ["Quant", "cept"].join("");
  const userPath = ["/", "Users", "/example/work"].join("");
  await write(root, "README.md", `Do not publish ${userPath} or ${prohibitedName}.\n`);
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /absolute user path/u);
  assert.match(result.stderr, /prohibited product reference/u);
});

test("rejects private keys and common access tokens without printing their values", async () => {
  const root = await makeValidPublicTree();
  const privateMarker = ["-----BEGIN ", "PRIVATE KEY-----"].join("");
  const accessToken = ["gh", "p_", "A".repeat(40)].join("");
  await write(root, "leak.txt", `${privateMarker}\n${accessToken}\n`);
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /private key/u);
  assert.match(result.stderr, /access token/u);
  assert.doesNotMatch(result.stderr, new RegExp(accessToken, "u"));
});

test("rejects required manifests removed from the index even when their files remain", async (context) => {
  for (const path of [
    ".agents/plugins/marketplace.json",
    "plugins/sample/.codex-plugin/plugin.json",
  ]) {
    await context.test(path, async () => {
      const root = await makeValidPublicTree();
      execFileSync("git", ["rm", "--cached", "--quiet", "--", path], { cwd: root });

      const result = scan(root);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /required manifest is not a tracked regular file/u);
    });
  }
});

test("rejects tracked symbolic links and gitlinks without reading their targets", async (context) => {
  await context.test("symbolic link", async () => {
    const root = await makeValidPublicTree();
    const outside = join(dirname(root), `outside-${Date.now()}.txt`);
    temporaryRoots.push(outside);
    await writeFile(outside, "safe external fixture\n", "utf8");
    await symlink(outside, join(root, "linked.txt"));
    execFileSync("git", ["add", "linked.txt"], { cwd: root });

    const result = scan(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /symbolic link is tracked/u);
  });

  await context.test("gitlink", async () => {
    const root = await makeValidPublicTree();
    const emptyTree = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";
    execFileSync("git", ["update-index", "--add", "--cacheinfo", `160000,${emptyTree},vendor/module`], { cwd: root });

    const result = scan(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /gitlink is tracked/u);
  });
});

test("scans UTF-16 and NUL-containing tracked blobs for private material", async (context) => {
  const marker = ["-----BEGIN EC ", "PRIVATE KEY-----"].join("");
  await context.test("UTF-16 little endian", async () => {
    const root = await makeValidPublicTree();
    await writeBytes(root, "encoded-le.bin", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(marker, "utf16le")]));
    execFileSync("git", ["add", "encoded-le.bin"], { cwd: root });
    const result = scan(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /private key/u);
  });

  await context.test("UTF-16 big endian", async () => {
    const root = await makeValidPublicTree();
    const littleEndian = Buffer.from(marker, "utf16le");
    littleEndian.swap16();
    await writeBytes(root, "encoded-be.bin", Buffer.concat([Buffer.from([0xfe, 0xff]), littleEndian]));
    execFileSync("git", ["add", "encoded-be.bin"], { cwd: root });
    const result = scan(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /private key/u);
  });

  await context.test("raw ASCII inside a NUL blob", async () => {
    const root = await makeValidPublicTree();
    const dsaMarker = ["-----BEGIN DSA ", "PRIVATE KEY-----"].join("");
    await writeBytes(root, "raw.bin", Buffer.concat([Buffer.from([0, 1, 0]), Buffer.from(dsaMarker, "ascii"), Buffer.from([0])]));
    execFileSync("git", ["add", "raw.bin"], { cwd: root });
    const result = scan(root);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /private key/u);
  });
});

test("rejects expanded project and payment token formats without exposing values", async (context) => {
  for (const [name, token] of [
    ["project", ["sk", "-proj-", "A".repeat(32)].join("")],
    ["payment", ["sk", "_live_", "B".repeat(32)].join("")],
  ]) {
    await context.test(name, async () => {
      const root = await makeValidPublicTree();
      await write(root, "expanded-token.txt", `${token}\n`);
      execFileSync("git", ["add", "expanded-token.txt"], { cwd: root });
      const result = scan(root);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /access token/u);
      assert.doesNotMatch(result.stderr, new RegExp(token, "u"));
    });
  }
});

test("rejects case-insensitive macOS and Windows user roots with or without trailing separators", async (context) => {
  for (const [name, userPath] of [
    ["mac without trailing separator", ["/", "users", "/Example"].join("")],
    ["mac with trailing path", ["/", "USERS", "/Example/work"].join("")],
    ["Windows without trailing separator", ["C:", "\\", "uSeRs", "\\Example"].join("")],
    ["Windows with forward separators", ["d:", "/", "USERS", "/Example/work"].join("")],
  ]) {
    await context.test(name, async () => {
      const root = await makeValidPublicTree();
      await write(root, "path.txt", `${userPath}\n`);
      execFileSync("git", ["add", "path.txt"], { cwd: root });
      const result = scan(root);
      assert.equal(result.status, 1);
      assert.match(result.stderr, /absolute user path/u);
    });
  }
});

test("rejects a missing build artifact referenced by the MCP manifest", async () => {
  const root = await makeValidPublicTree();
  await rm(join(root, "plugins/sample/mcp-server/node/dist/index.js"));
  execFileSync("git", ["add", "-A"], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing manifest target/u);
  assert.match(result.stderr, /missing build output/u);
});

test("rejects manifest targets that escape the public repository", async () => {
  const root = await makeValidPublicTree();
  await write(root, ".agents/plugins/marketplace.json", JSON.stringify({
    name: "sample",
    plugins: [{ name: "sample", source: { source: "local", path: "../outside" } }],
  }));
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /target escapes repository/u);
});

test("bounds diagnostics when many tracked files violate the same rule", async () => {
  const root = await makeValidPublicTree();
  for (let index = 0; index < 60; index += 1) {
    const userPath = ["/", "Users", `/example/${index}`].join("");
    await write(root, `private-${index}.txt`, `${userPath}\n`);
  }
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /additional finding/u);
  assert.ok(result.stderr.split("\n").length <= 30, "diagnostics must remain bounded");
});

test("sanitizes diagnostic paths and caps their total UTF-8 size", async () => {
  const root = await makeValidPublicTree();
  const userPath = ["/", "Users", "/example"].join("");
  const forgedPath = ["bad", "\n", "forged finding", "\u001b", ".txt"].join("");
  await write(root, forgedPath, `${userPath}\n`);
  for (let index = 0; index < 30; index += 1) {
    await write(root, `${"x".repeat(180)}-${String(index).padStart(2, "0")}.txt`, `${userPath}\n`);
  }
  execFileSync("git", ["add", "."], { cwd: root });

  const result = scan(root);
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stderr, /\u001b|\r/u);
  assert.doesNotMatch(result.stderr, /bad\nforged finding/u);
  assert.ok(Buffer.byteLength(result.stderr, "utf8") <= 4096, "diagnostics must have a byte cap");
});
