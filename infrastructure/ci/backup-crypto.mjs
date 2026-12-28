#!/usr/bin/env node
/**
 * Encrypts and decrypts ZORA database backup bundles with AES-256-GCM.
 * The key comes only from the BACKUP_ENCRYPTION_KEY environment variable and
 * is never printed. Output includes a SHA-256 checksum of the encrypted file.
 * Usage:
 *   node infrastructure/ci/backup-crypto.mjs encrypt <backupDir> <outFile>
 *   node infrastructure/ci/backup-crypto.mjs decrypt <inFile> <outDir>
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const MAGIC = Buffer.from("ZORABK01", "ascii");
const SALT_LEN = 16;
const IV_LEN = 12;
const TAG_LEN = 16;
const MIN_KEY_LENGTH = 32;
const REQUIRED_FILES = ["schema.sql", "data.sql", "stats.json", "manifest.json"];

function fail(message) {
  console.error(`FAIL backup crypto: ${message}`);
  process.exit(1);
}

function getSecret() {
  const secret = process.env.BACKUP_ENCRYPTION_KEY || "";
  if (secret.length < MIN_KEY_LENGTH) {
    fail(`BACKUP_ENCRYPTION_KEY must be set and at least ${MIN_KEY_LENGTH} characters`);
  }
  return secret;
}

function deriveKey(secret, salt) {
  return crypto.scryptSync(secret, salt, 32, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 128 * 1024 * 1024,
  });
}

const [mode, input, output] = process.argv.slice(2);

if (mode === "encrypt") {
  if (!input || !output) fail("usage: encrypt <backupDir> <outFile>");
  const dir = path.resolve(input);
  const outFile = path.resolve(output);
  const secret = getSecret();

  const files = {};
  for (const name of REQUIRED_FILES) {
    const file = path.join(dir, name);
    if (!fs.existsSync(file)) fail(`missing ${name}`);
    const bytes = fs.readFileSync(file);
    if (bytes.length === 0) fail(`${name} is empty`);
    files[name] = bytes.toString("base64");
  }

  const payload = Buffer.from(
    JSON.stringify({ version: 1, createdAt: new Date().toISOString(), files }),
    "utf8",
  );
  const salt = crypto.randomBytes(SALT_LEN);
  const iv = crypto.randomBytes(IV_LEN);
  const key = deriveKey(secret, salt);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(MAGIC);
  const ciphertext = Buffer.concat([cipher.update(payload), cipher.final()]);
  const tag = cipher.getAuthTag();
  const bundle = Buffer.concat([MAGIC, salt, iv, tag, ciphertext]);

  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, bundle, { mode: 0o600 });
  const digest = crypto.createHash("sha256").update(bundle).digest("hex");
  fs.writeFileSync(`${outFile}.sha256`, `${digest}  ${path.basename(outFile)}\n`, { mode: 0o600 });
  console.log(
    `PASS backup encryption: ${REQUIRED_FILES.length} files encrypted into ${path.basename(outFile)} (${bundle.length} bytes) with a SHA-256 checksum file.`,
  );
} else if (mode === "decrypt") {
  if (!input || !output) fail("usage: decrypt <inFile> <outDir>");
  const inFile = path.resolve(input);
  const outDir = path.resolve(output);
  const secret = getSecret();

  if (!fs.existsSync(inFile)) fail("encrypted backup file is missing");
  const bundle = fs.readFileSync(inFile);
  const headerLength = MAGIC.length + SALT_LEN + IV_LEN + TAG_LEN;
  if (bundle.length <= headerLength) fail("encrypted backup file is truncated");
  if (!bundle.subarray(0, MAGIC.length).equals(MAGIC)) {
    fail("encrypted backup file has an invalid header");
  }

  let offset = MAGIC.length;
  const salt = bundle.subarray(offset, offset + SALT_LEN);
  offset += SALT_LEN;
  const iv = bundle.subarray(offset, offset + IV_LEN);
  offset += IV_LEN;
  const tag = bundle.subarray(offset, offset + TAG_LEN);
  offset += TAG_LEN;
  const ciphertext = bundle.subarray(offset);

  let parsed;
  try {
    const key = deriveKey(secret, salt);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(MAGIC);
    decipher.setAuthTag(tag);
    const payload = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    parsed = JSON.parse(payload.toString("utf8"));
  } catch {
    fail("decryption failed: wrong key or corrupted backup");
  }

  if (!parsed || parsed.version !== 1 || !parsed.files || typeof parsed.files !== "object") {
    fail("decrypted backup payload has an invalid format");
  }
  const names = Object.keys(parsed.files).sort();
  const expectedNames = [...REQUIRED_FILES].sort();
  if (names.join(",") !== expectedNames.join(",")) {
    fail("decrypted backup payload has an unexpected file list");
  }

  const decoded = {};
  for (const name of REQUIRED_FILES) {
    const value = parsed.files[name];
    if (typeof value !== "string") fail(`${name} is not valid encrypted content`);
    const bytes = Buffer.from(value, "base64");
    if (bytes.length === 0) fail(`decrypted ${name} is empty`);
    decoded[name] = bytes;
  }

  fs.mkdirSync(outDir, { recursive: true });
  let total = 0;
  for (const name of REQUIRED_FILES) {
    const bytes = decoded[name];
    total += bytes.length;
    fs.writeFileSync(path.join(outDir, name), bytes, { mode: 0o600 });
  }
  console.log(
    `PASS backup decryption: ${REQUIRED_FILES.length} files restored (${total} bytes) and authenticated.`,
  );
} else {
  fail("usage: backup-crypto.mjs <encrypt|decrypt> <input> <output>");
}
