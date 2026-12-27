#!/usr/bin/env node
/** Repository safety and secret scan for tracked files only. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = process.cwd();
const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
  .split("\0")
  .filter(Boolean);

const failures = [];
const ALLOWED_ENV_FILES = new Set([".env.example", ".env.production.example"]);
const FORBIDDEN_PATTERNS = [
  { label: "local environment file", pattern: /^\.env(\.|$)/, allow: ALLOWED_ENV_FILES },
  { label: "Vercel local state", pattern: /(^|\/)\.vercel\// },
  { label: "local database", pattern: /^\.localdb/ },
  { label: "node_modules", pattern: /(^|\/)node_modules\// },
  { label: "private key file", pattern: /\.(pem|key|p12|pfx)$/i },
  { label: "database file", pattern: /\.(db|sqlite|sqlite3|sqlite3-.*|db-.*)$/i },
  { label: "TypeScript build cache", pattern: /\.tsbuildinfo$/ },
  { label: "private grading references", pattern: /(^|\/)qa\/references\// },
  { label: "local preview artifacts", pattern: /(^|\/)\.(?:zora|freebuff)\// },
  { label: "temporary test directory", pattern: /(^|\/)\.tmp-/ },
];

const SECRET_PATTERNS = [
  { label: "private key block", pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: "AWS access key", pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "GitHub token", pattern: /\bgh[pousr]_[A-Za-z0-9]{36,}\b/ },
  { label: "GitHub fine-grained token", pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/ },
  { label: "OpenAI-style secret key", pattern: /\bsk-[A-Za-z0-9_-]{32,}\b/ },
  { label: "Google API key", pattern: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { label: "JWT-like token", pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/ },
];

const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".bmp", ".avif",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".mp3", ".mp4", ".webm", ".mov", ".wav", ".ogg", ".pdf", ".zip", ".gz", ".br",
]);

for (const file of tracked) {
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.pattern.test(file) && !(rule.allow && rule.allow.has(file))) {
      failures.push(`${file}: ${rule.label} must not be tracked`);
    }
  }
  const extension = path.extname(file).toLowerCase();
  if (BINARY_EXTENSIONS.has(extension)) continue;
  const full = path.join(root, file);
  let fd;
  let content;
  try {
    fd = fs.openSync(full, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;
    content = fs.readFileSync(fd, "utf8");
  } catch {
    failures.push(`${file}: tracked file could not be safely read`);
    continue;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
  for (const rule of SECRET_PATTERNS) {
    if (rule.pattern.test(content)) failures.push(`${file}: looks like a ${rule.label}`);
  }
  if (file.startsWith(".github/workflows/") && /\bpull_request_target\b/.test(content)) {
    failures.push(`${file}: pull_request_target is not allowed`);
  }
}

if (failures.length > 0) {
  for (const failure of failures) console.error(`FAIL: ${failure}`);
  process.exit(1);
}

console.log(`PASS repository safety: ${tracked.length} tracked files, no forbidden files or secret patterns.`);
