// Downloads the latin woff2 files used by the design system into public/fonts.
// Run once with: bun scripts/fetch-fonts.ts
import { writeFile } from "node:fs/promises";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const families: { file: string; query: string }[] = [
  { file: "space-grotesk", query: "Space+Grotesk:wght@400;500;600;700" },
  { file: "inter", query: "Inter:wght@400;500;600" },
  { file: "jetbrains-mono", query: "JetBrains+Mono:wght@400;500" },
  { file: "ibm-plex-mono", query: "IBM+Plex+Mono:wght@400" },
];

const outDir = new URL("../public/fonts/", import.meta.url);

for (const family of families) {
  const css = await fetch(`https://fonts.googleapis.com/css2?family=${family.query}&display=swap`, {
    headers: { "User-Agent": UA },
  }).then((r) => r.text());

  for (const block of css.split("/* ")) {
    if (!block.startsWith("latin */")) continue;
    for (const match of block.matchAll(/font-weight: (\d+);[\s\S]*?url\((https[^)]+\.woff2)\)/g)) {
      const weight = match[1];
      const url = match[2];
      const name = `${family.file}-${weight}.woff2`;
      const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
      await writeFile(new URL(name, outDir), bytes);
      console.log(`${name} ${bytes.byteLength} bytes`);
    }
  }
}
