import { open, rename, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";

/** Publish a complete artifact without following or truncating an existing link. */
export async function saveArtifact(destination, data, limit = 8 * 1024 * 1024) {
  const file = destination instanceof URL ? fileURLToPath(destination) : destination;
  const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : data;
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > limit) {
    throw new Error("Invalid artifact size");
  }
  const tmp = file + "." + randomUUID() + ".tmp";
  const handle = await open(tmp, "wx", 0o600);
  try {
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(tmp, file);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}
