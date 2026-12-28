#!/usr/bin/env node
/**
 * Verifies that a backup artifact contains only the encrypted bundle and its
 * SHA-256 checksum, and that the bundle matches the checksum.
 * Usage: node infrastructure/ci/verify-backup-artifact.mjs <artifactDir>
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const dir = path.resolve(process.argv[2] || "artifact");
const MAGIC = "ZORABK01";

function fail(message) {
  console.error(`FAIL backup artifact: ${message}`);
  process.exit(1);
}

if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) fail("artifact directory is missing");
const names = fs.readdirSync(dir).sort();
if (names.join(",") !== "backup.enc,backup.enc.sha256") {
  fail(`unexpected artifact contents: ${names.join(", ") || "(empty)"}; expected only backup.enc and backup.enc.sha256`);
}

const checksumText = fs.readFileSync(path.join(dir, "backup.enc.sha256"), "utf8").trim();
const match = /^([a-f0-9]{64})\s+\*?backup\.enc$/i.exec(checksumText);
if (!match) fail("backup.enc.sha256 is not a valid SHA-256 checksum line for backup.enc");

const bundle = fs.readFileSync(path.join(dir, "backup.enc"));
if (bundle.length < 44) fail("backup.enc is too small to be an encrypted bundle");
if (bundle.subarray(0, MAGIC.length).toString("ascii") !== MAGIC) {
  fail("backup.enc is not an encrypted ZORA backup bundle");
}
const actual = createHash("sha256").update(bundle).digest("hex");
if (actual !== match[1].toLowerCase()) fail("backup.enc does not match backup.enc.sha256");

console.log(
  `PASS backup artifact: only backup.enc (${bundle.length} bytes) and backup.enc.sha256 are present; the checksum matches.`,
);
