#!/usr/bin/env node
/**
 * Validates a schema/data backup pair and writes or verifies a SHA-256 manifest.
 * Usage:
 *   node infrastructure/ci/verify-backup-files.mjs backup --write-manifest
 *   node infrastructure/ci/verify-backup-files.mjs backup --verify-manifest
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { createHash } from "node:crypto";

const args = process.argv.slice(2);
const dir = path.resolve(args.find((arg) => !arg.startsWith("--")) || "backup");
const writeManifest = args.includes("--write-manifest");
const verifyManifest = args.includes("--verify-manifest");

function fail(message) {
  console.error(`FAIL backup verification: ${message}`);
  process.exit(1);
}

function fileInfo(name) {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) fail(`missing ${name}`);
  const bytes = fs.readFileSync(file);
  if (bytes.length === 0) fail(`${name} is empty`);
  if (bytes.includes(0)) fail(`${name} contains binary NUL bytes`);
  const text = bytes.toString("utf8");
  return {
    name,
    bytes: bytes.length,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    text,
  };
}

const schema = fileInfo("schema.sql");
const data = fileInfo("data.sql");

const schemaTables = (schema.text.match(/\bCREATE TABLE\b/gi) || []).length;
const dataCopies = (data.text.match(/^(?:COPY|INSERT INTO)\s+public\./gim) || []).length;
if (schemaTables === 0) fail("schema.sql has no CREATE TABLE statement");
if (dataCopies === 0) fail("data.sql has no COPY or INSERT INTO public.* statement");

const expected = {
  generatedAt: new Date().toISOString(),
  commit: process.env.GITHUB_SHA || null,
  runId: process.env.GITHUB_RUN_ID || null,
  schemaTables,
  dataCopies,
  files: {
    "schema.sql": { bytes: schema.bytes, sha256: schema.sha256 },
    "data.sql": { bytes: data.bytes, sha256: data.sha256 },
  },
};

if (verifyManifest) {
  const manifestFile = path.join(dir, "manifest.json");
  if (!fs.existsSync(manifestFile)) fail("manifest.json is missing");
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, "utf8"));
  } catch {
    fail("manifest.json is not valid JSON");
  }
  for (const key of ["schema.sql", "data.sql"]) {
    const actual = expected.files[key];
    const saved = manifest?.files?.[key];
    if (!saved || saved.sha256 !== actual.sha256 || saved.bytes !== actual.bytes) {
      fail(`${key} does not match manifest.json`);
    }
  }
  console.log(
    `PASS backup verification: schema.sql (${schema.bytes} bytes, ${schemaTables} tables), data.sql (${data.bytes} bytes, ${dataCopies} data blocks), checksums match manifest.`,
  );
} else {
  if (writeManifest) {
    fs.writeFileSync(path.join(dir, "manifest.json"), `${JSON.stringify(expected, null, 2)}\n`, "utf8");
  }
  console.log(
    `PASS backup verification: schema.sql (${schema.bytes} bytes, ${schemaTables} tables), data.sql (${data.bytes} bytes, ${dataCopies} data blocks)${writeManifest ? " — manifest.json written" : ""}.`,
  );
}
