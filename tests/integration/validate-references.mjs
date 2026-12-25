// Validate the private reference workspace against the current curriculum.
// Run: node tests/integration/validate-references.mjs
// Writes docs/reference-validation.json (no solution source code).
import fs from "node:fs";
import { createHash } from "node:crypto";

const workspacePath = "qa/references/references-workspace.json";
const fullPath = "qa/references/full-references.json";
const tracksPath = "packages/curriculum/v2/data/tracks.json";
const sourcePath = ".cloud-attachments/ce941fcc6ff91d4294ab8b651f6c1e5258e1a6d54d927d0dfa440d0d73e9e3d3.txt";
const TRACK_IDS = ["C", "CPP", "JAVA", "PY", "HTML", "CSS", "JS", "TS", "PHP", "CS", "RB", "GO", "RS", "KT", "SQL", "PLS", "TSQL"];
const EXTENSIONS = {
  C: ["c"],
  CPP: ["cpp", "cc"],
  JAVA: ["java"],
  PY: ["py"],
  HTML: ["html", "htm"],
  CSS: ["css"],
  JS: ["js"],
  TS: ["ts"],
  PHP: ["php"],
  CS: ["cs"],
  RB: ["rb"],
  GO: ["go"],
  RS: ["rs"],
  KT: ["kt"],
  SQL: ["sql"],
  PLS: ["sql", "pls"],
  TSQL: ["sql"],
};

const workspace = JSON.parse(fs.readFileSync(workspacePath, "utf8"));
const full = JSON.parse(fs.readFileSync(fullPath, "utf8"));
const curriculum = JSON.parse(fs.readFileSync(tracksPath, "utf8"));
const curriculumIds = new Set();
const curriculumTrackOf = {};
for (const track of curriculum) {
  for (const task of track.tasks) {
    curriculumIds.add(task.id);
    curriculumTrackOf[task.id] = track.id;
  }
}

const rawText = fs.readFileSync(sourcePath, "utf8");
const packed = JSON.parse(rawText);
const recoveredIds = Object.entries(packed.recoveredIds ?? {}).flatMap(([track, range]) => {
  const [start, end] = String(range).split("-").map(Number);
  const ids = [];
  for (let n = start; n <= end; n += 1) ids.push(`${track}-${String(n).padStart(3, "0")}`);
  return ids;
});
const endMarkerPresent = full.end === "ZORA_1700_END" && packed.end === "ZORA_PACK_END";
const archiveSha = createHash("sha256").update(JSON.stringify(full.tasks)).digest("hex");

const tasks = workspace.tasks ?? {};
const presentIds = Object.keys(tasks);
const issues = [];

if (!endMarkerPresent) issues.push("Recovery archive end markers are missing.");
if (presentIds.length !== 1700) issues.push(`Expected 1700 references, found ${presentIds.length}.`);
if (Object.keys(full.tasks ?? {}).length !== 1700) issues.push("Full archive does not contain 1700 tasks.");
if (Object.keys(full.pythonStdinAdapters ?? {}).length !== 99) issues.push("Full archive does not contain 99 Python stdin adapters.");
if (Object.keys(full.supportFiles ?? {}).length !== 19) issues.push("Full archive does not contain 19 support files.");

const perTrack = {};
const missingByTrack = {};
const unmatchedIds = [];
let uniqueValid = 0;
for (const trackId of TRACK_IDS) {
  perTrack[trackId] = { total: 100, present: 0, missing: 0, wrongExtension: [], emptyCode: [], mismatchCurriculum: [], badExamples: [] };
  missingByTrack[trackId] = [];
  for (let n = 1; n <= 100; n += 1) {
    const id = `${trackId}-${String(n).padStart(3, "0")}`;
    const ref = tasks[id];
    if (!ref) {
      perTrack[trackId].missing += 1;
      missingByTrack[trackId].push(id);
      continue;
    }
    perTrack[trackId].present += 1;
    const code = typeof ref.code === "string" ? ref.code : "";
    if (!code.trim()) perTrack[trackId].emptyCode.push(id);
    const ext = String(ref.file ?? "").split(".").pop()?.toLowerCase() ?? "";
    if (!EXTENSIONS[trackId].includes(ext)) perTrack[trackId].wrongExtension.push(id);
    if (!curriculumIds.has(id) || curriculumTrackOf[id] !== trackId) perTrack[trackId].mismatchCurriculum.push(id);
    if (!Array.isArray(ref.examples) || ref.examples.length !== 3) perTrack[trackId].badExamples.push(id);
    if (code.trim() && EXTENSIONS[trackId].includes(ext) && curriculumIds.has(id)) uniqueValid += 1;
  }
}

for (const id of presentIds) {
  if (!curriculumIds.has(id)) unmatchedIds.push(id);
}
const unexpectedTracks = [...new Set(presentIds.map((id) => id.split("-")[0]))].filter((tr) => !TRACK_IDS.includes(tr));
if (unmatchedIds.length > 0) issues.push(`${unmatchedIds.length} reference IDs do not match the curriculum.`);
if (unexpectedTracks.length > 0) issues.push(`Unexpected track prefixes: ${unexpectedTracks.join(", ")}`);
if (recoveredIds.length !== 492) issues.push(`Recovery file declares ${recoveredIds.length} recovered IDs instead of 492.`);

const report = {
  generatedAt: new Date().toISOString(),
  format: "zora-learn-references-v1",
  sourceSavedBytes: rawText.length,
  sourceSha256: createHash("sha256").update(rawText).digest("hex"),
  archiveSha256: packed.archiveSha256,
  archiveBytes: packed.archiveBytes,
  archiveContentFingerprint: archiveSha,
  endMarkerPresent,
  endMarkers: { pack: packed.end, references: full.end },
  expectedTotal: 1700,
  presentTotal: presentIds.length,
  uniqueValid,
  expectedLanguages: TRACK_IDS.length,
  languagesPresent: TRACK_IDS.filter((tr) => perTrack[tr].present > 0).length,
  curriculumIdsMatched: presentIds.filter((id) => curriculumIds.has(id)).length,
  missingTotal: 1700 - presentIds.length,
  recoveredIdsDeclared: recoveredIds.length,
  supportFiles: Object.keys(full.supportFiles ?? {}).length,
  pythonStdinAdapters: Object.keys(full.pythonStdinAdapters ?? {}).length,
  perTrack,
  missingByTrack,
  issues,
  privacy: {
    location: "qa/references/",
    usedByCurriculum: false,
    usedByGrading: false,
    publicDirectory: false,
  },
};
fs.mkdirSync("docs", { recursive: true });
fs.writeFileSync("docs/reference-validation.json", JSON.stringify(report, null, 2));
console.log(
  `reference-validation: ${presentIds.length}/1700 present, ${uniqueValid} valid, ${report.languagesPresent}/17 languages, endMarker=${endMarkerPresent}, missing=${report.missingTotal}`,
);
for (const [tr, stat] of Object.entries(perTrack)) {
  if (stat.present !== 100 || stat.emptyCode.length || stat.wrongExtension.length || stat.mismatchCurriculum.length || stat.badExamples.length) {
    console.log(`  ${tr}: present=${stat.present}, missing=${stat.missing}, empty=${stat.emptyCode.length}, wrongExt=${stat.wrongExtension.length}, mismatch=${stat.mismatchCurriculum.length}, badExamples=${stat.badExamples.length}`);
  }
}
for (const issue of issues) console.log(`  ISSUE: ${issue}`);
if (issues.length > 0) process.exitCode = 2;
