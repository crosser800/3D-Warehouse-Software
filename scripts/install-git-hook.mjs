import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const hooks = execFileSync("git", ["rev-parse", "--git-path", "hooks"], { encoding: "utf8" }).trim();
const hook = join(hooks, "pre-commit");
const source = "#!/bin/sh\nexec node scripts/check-staged-secrets.mjs\n";
if (existsSync(hook)) {
  if (readFileSync(hook, "utf8") !== source) throw new Error("Existing pre-commit hook preserved. Add npm run check:secrets to it manually.");
} else {
  writeFileSync(hook, source, { flag: "wx", mode: 0o755 });
}
console.log("Installed staged secret check in", hook);
