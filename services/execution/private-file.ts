import { closeSync, constants, openSync, writeSync } from "node:fs";
import { basename, join } from "node:path";

/** Create one bounded source file inside a fresh, private grader directory. */
export function createSource(dir: string, name: string, source: string) {
  if (!name || basename(name) !== name || name === "." || name === ".." || source.includes("\0")) {
    throw new Error("Invalid runner source");
  }
  const bytes = Buffer.from(source, "utf8");
  if (bytes.length > 2 * 1024 * 1024) throw new Error("Runner source exceeds 2 MiB");
  const flags = constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW;
  const fd = openSync(join(dir, name), flags, 0o600);
  try {
    let offset = 0;
    while (offset < bytes.length) {
      const n = writeSync(fd, bytes, offset, bytes.length - offset);
      if (!n) throw new Error("Incomplete runner file");
      offset += n;
    }
  } finally {
    closeSync(fd);
  }
}
