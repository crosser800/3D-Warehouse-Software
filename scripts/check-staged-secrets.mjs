import { execFileSync } from "node:child_process";

function git(...args) {
  try {
    return execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  } catch {
    console.error("Could not inspect staged files. Commit blocked.");
    process.exit(1);
  }
}

const files = git("diff", "--cached", "--name-only", "--no-renames", "--diff-filter=AMT", "-z").split("\0").filter(Boolean);
const ignored = new Set(git("ls-files", "--cached", "--ignored", "--exclude-from=.gitignore", "-z").split("\0"));
const checks = [
  ["private key", /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/],
  ["database credentials", /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?):\/\/[^\s/:]+:[^\s@]+@/i],
  ["Supabase secret", /\bsb_(?:secret|publishable)_[\w-]{16,}|\bsbp_[a-f0-9]{40}\b/],
  ["JWT", /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{12,}/],
  ["access token", /\b(?:gh[pousr]_|github_pat_|sk-(?:proj-)?|AIza|AKIA)[\w-]{16,}/],
  ["credential assignment", /\b[\w-]*(?:password|api[_-]?key|service[_-]?role[_-]?key|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*["'][^"'\s]{8,}["']/i],
  ["environment credential", /^\s*(?:export\s+)?[\w-]*(?:PASSWORD|API_KEY|SERVICE_ROLE_KEY|ACCESS_TOKEN|CLIENT_SECRET|PRIVATE_KEY)\s*=\s*[\w+/=-]{8,}\s*(?:#.*)?$/im],
];

for (const path of files) {
  let issue;
  if (ignored.has(path)) {
    issue = "ignored file";
  } else {
    // Read the index, including partially staged edits, never the working copy.
    const contents = git("cat-file", "blob", ":" + path);
    issue = checks.find(([, pattern]) => pattern.test(contents))?.[0];
  }
  if (issue) {
    console.error(`Blocked ${JSON.stringify(path)} (${issue}). Remove the sensitive content from staging before committing.`);
    process.exitCode = 1;
  }
}
