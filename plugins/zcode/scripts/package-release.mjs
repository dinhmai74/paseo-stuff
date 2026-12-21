import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
const prefix = git("rev-parse", "--show-prefix").trim();
const show = (file) => git("show", `HEAD:./${file}`);
const args = process.argv.slice(2);
assert(args.length === 0 || (args.length === 2 && args[0] === "--output"),
  "Usage: npm run release:pack -- [--output /absolute/output/directory]");
assert(prefix === "" || prefix === "plugins/zcode/",
  "Run release packaging from the standalone root or plugins/zcode");
assert.equal(git("status", "--porcelain", "--untracked-files=all", "--", ".").trim(), "",
  "Commit all ZCode changes before packaging; archives are built from HEAD.");

const commit = git("rev-parse", "HEAD").trim();
const pkg = JSON.parse(show("package.json"));
const lock = JSON.parse(show("package-lock.json"));
assert.match(pkg.version, /^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/);
assert.equal(lock.version, pkg.version, "Lockfile version must match the package");
assert.equal(lock.packages[""].version, pkg.version, "Root lockfile version must match");
assert.equal(lock.packages["node_modules/zcode-acp-server"].version, pkg.dependencies["zcode-acp-server"]);
const files = git("ls-tree", "-r", "--name-only", "HEAD", "--", ".").trim().split("\n");
const releaseFiles = [
  ".gitignore",
  ".vscode/extensions.json",
  "CHANGELOG.md",
  "LICENSE",
  "OVERVIEW.md",
  "README.md",
  "README_CN.md",
  "icon.svg",
  "images/zcode-usage-card.png",
  "index.server.ts",
  "package-lock.json",
  "package.json",
  "paseo-plugin.json",
  "scripts/package-release.mjs",
  "scripts/patch-zcode-acp.mjs",
  "scripts/smoke.mjs",
  "server/accounts/accounts.test.ts",
  "server/accounts/activeAccount.ts",
  "server/accounts/config.ts",
  "server/accounts/constants.ts",
  "server/accounts/credentials.ts",
  "server/accounts/request.ts",
  "server/accounts/types.ts",
  "server/plugin.ts",
  "server/provider/bridge.ts",
  "server/provider/catalog.ts",
  "server/provider/constants.ts",
  "server/provider/node-runtime.ts",
  "server/provider/types.ts",
  "server/provider/zcode.ts",
  "server/usage/index.test.ts",
  "server/usage/index.ts",
  "server/usage/quota.test.ts",
  "server/usage/quota.ts",
  "server/usage/report.test.ts",
  "server/usage/report.ts",
  "server/usage/types.ts",
  "test/acp.test.ts",
  "test/fixtures/launch-probe.mjs",
  "test/fixtures/model-catalog.d.mts",
  "test/fixtures/model-catalog.mjs",
  "test/fixtures/model-guard-input.ts",
  "test/fixtures/model-probe.mjs",
  "test/launch.test.ts",
  "test/models.test.ts",
  "test/patch-zcode-acp.test.ts",
  "tsconfig.json",
  "vite.config.ts",
];
for (const file of releaseFiles) {
  assert(files.includes(file), `Release is missing ${file}`);
}
const unexpectedFiles = files.filter((file) => !releaseFiles.includes(file) && !(prefix && file === "install.sh"));
assert.deepEqual(unexpectedFiles, [], `Release contains unlisted files: ${unexpectedFiles.join(", ")}`);

const output = args[1] ? path.resolve(args[1]) : fs.mkdtempSync(path.join(os.tmpdir(), "paseo-zcode-release-"));
fs.mkdirSync(output, { recursive: true });
const stem = `${pkg.name}-${pkg.version}`;
const artifacts = [];
for (const [format, extension] of [["zip", "zip"], ["tar.gz", "tar.gz"]]) {
  const filename = `${stem}.${extension}`;
  git("archive", `--format=${format}`, `--prefix=${stem}/`, `--output=${path.join(output, filename)}`, commit, "--", ...releaseFiles);
  artifacts.push(filename);
}
fs.writeFileSync(path.join(output, "CHANGELOG.md"), show("CHANGELOG.md"));
artifacts.push("CHANGELOG.md");
fs.writeFileSync(path.join(output, "release-manifest.json"), JSON.stringify({
  name: pkg.name, version: pkg.version, commit,
  requirements: JSON.parse(show("paseo-plugin.json")).requirements,
  node: pkg.engines.node, bridge: pkg.dependencies["zcode-acp-server"],
  contents: "Plugin source, manifest, lockfile, documentation and regression tests; dependencies are installed by Paseo.",
  files: artifacts,
}, null, 2) + "\n");
artifacts.push("release-manifest.json");
const sums = artifacts.map((file) => `${createHash("sha256").update(fs.readFileSync(path.join(output, file))).digest("hex")}  ${file}`);
fs.writeFileSync(path.join(output, "SHA256SUMS"), sums.join("\n") + "\n");
console.log(JSON.stringify({ version: pkg.version, commit, output, files: [...artifacts, "SHA256SUMS"] }, null, 2));
