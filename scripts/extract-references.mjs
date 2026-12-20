// Extract complete task reference records from the attached JSON even if the
// attachment was cut off before its end marker. Writes private QA data only.
import fs from "node:fs";
import path from "node:path";

const src = ".cloud-attachments/1b1be70e505ee7a7d17c117263c01e428d8f667b94e5cee6c715264b046d4b4e.txt";
const text = fs.readFileSync(src, "utf8");
const header = /^\{/.test(text) ? text.slice(0, 2000) : "";
const hasEnd = text.includes("ZORA_1700_END");

const TRACKS = ["C", "CPP", "JAVA", "PY", "HTML", "CSS", "JS", "TS", "PHP", "CS", "RB", "GO", "RS", "KT", "SQL", "PLS", "TSQL"];
const records = {};

function findObjectEnd(start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === "\\") escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === "{") depth += 1;
    else if (c === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

const idRe = /"(C|CPP|JAVA|PY|HTML|CSS|JS|TS|PHP|CS|RB|GO|RS|KT|SQL|PLS|TSQL)-(\d{3})":\{/g;
let match;
while ((match = idRe.exec(text))) {
  const id = `${match[1]}-${match[2]}`;
  const objStart = match.index + match[0].length - 1;
  const end = findObjectEnd(objStart);
  if (end < 0) break;
  try {
    const value = JSON.parse(text.slice(objStart, end + 1));
    if (typeof value.code === "string" && value.code.trim().length > 0) records[id] = value;
  } catch {
    // incomplete record at the cut point
  }
  idRe.lastIndex = end;
}

const perTrack = {};
const missingByTrack = {};
for (const tr of TRACKS) {
  perTrack[tr] = 0;
  missingByTrack[tr] = [];
  for (let n = 1; n <= 100; n += 1) {
    const id = `${tr}-${String(n).padStart(3, "0")}`;
    if (records[id]) perTrack[tr] += 1;
    else missingByTrack[tr].push(id);
  }
}

const outDir = "qa/references";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, "references-workspace.json"),
  JSON.stringify({ extractedAt: new Date().toISOString(), source: src, hasEndMarker: hasEnd, count: Object.keys(records).length, perTrack, tasks: records }, null, 2),
);
console.log(JSON.stringify({ count: Object.keys(records).length, hasEndMarker: hasEnd, perTrack, missing: missingByTrack, sampleKeys: Object.keys(Object.values(records)[0] ?? {}) }, null, 2));
