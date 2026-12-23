import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cwd = mkdtempSync(join(tmpdir(), "warehouse-hook-"));
const run = (program, ...args) => execFileSync(program, args, { cwd, encoding: "utf8" });
const git = (...args) => run("git", ...args);
const fake = "sb_" + "secret_" + "a".repeat(30);
function blocked(path) {
  const result = spawnSync("git", ["hook", "run", "pre-commit"], { cwd, encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes(path));
  assert.ok(!result.stderr.includes(fake));
}

try {
  git("init", "--quiet");
  mkdirSync(join(cwd, "scripts"));
  for (const file of [".gitignore", ".env.example", "scripts/check-staged-secrets.mjs", "scripts/install-git-hook.mjs"]) {
    copyFileSync(file, join(cwd, file));
  }
  run(process.execPath, "scripts/install-git-hook.mjs");
  git("add", ".");
  assert.ok(git("ls-files").includes(".env.example"));
  git("hook", "run", "pre-commit");
  writeFileSync(join(cwd, ".env.production"), "VALUE=test");
  git("add", ".");
  assert.ok(!git("ls-files").includes(".env.production"));
  git("add", "-f", ".env.production");
  blocked(".env.production");
  git("rm", "--cached", ".env.production");
  const file = join(cwd, "warehouse config.js");
  writeFileSync(file, `const token = "${fake}";`);
  git("add", ".");
  writeFileSync(file, "const token = process.env.TOKEN;");
  blocked("warehouse config.js");
  git("add", ".");
  git("hook", "run", "pre-commit");
  console.log("Staged secret checks passed.");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
