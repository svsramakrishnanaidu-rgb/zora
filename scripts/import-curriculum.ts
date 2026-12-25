/**
 * Imports the ZORA curriculum into versioned JSON data files.
 *
 * Sources
 *  - .cloud-attachments/1797383607-...b64 : base64 copy of ZORA-Curriculum.json
 *    (tracks + first 264 labs; the attachment text is cut at 1,000,000 chars).
 *  - .cloud-attachments/be8f...txt : text of ZORA-Extra-Challenges.pdf, which
 *    holds every lab LAB-001..LAB-500 and every project brief.
 *
 * The script is repeatable: it always writes the same files from the same
 * sources and validates the counts before writing. No content is generated.
 *
 * Run: bun scripts/import-curriculum.ts
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const B64_PATH = path.join(ROOT, ".cloud-attachments/1797383607-e4ea5ccd-32e6-4c89-92db-8ba2b672656e.b64");
const PDF_TEXT_PATH = path.join(ROOT, ".cloud-attachments/be8f662447c2798cee8e5a092c4f9ad77197c914e6fcc367ee2106a8766aa21f.txt");
const OUT_DIR = path.join(ROOT, "packages/curriculum/v2/data");

const REQUIRED_TRACKS = ["HTML", "CSS", "JS", "PY", "SQL"];
const PROJECT_TITLES = [
  "Study planner",
  "Reading room",
  "Event desk",
  "Paper shop",
  "Commute planner",
  "Habit journal",
  "Project board",
  "Game league",
  "Workshop studio",
  "Learning analytics",
];
const PROJECT_SLUGS = [
  "study",
  "reading",
  "event",
  "paper",
  "commute",
  "habits",
  "project-board",
  "game-league",
  "workshop",
  "analytics",
];
const LANG_LABEL_TO_TRACK: Record<string, string> = {
  HTML: "HTML",
  CSS: "CSS",
  JavaScript: "JS",
  Python: "PY",
  SQL: "SQL",
};

type Check = { input: string; expected: string | number };
type Lab = {
  id: string;
  n: number;
  minutes: number;
  primaryTrack: string;
  title: string;
  concept: string;
  question: string;
  hint: string;
  checks: Check[];
};
type FeatureInput = { name: string; min: number; max: number };
type Feature = {
  id: string;
  feature: string;
  route: string;
  rule: string;
  inputs: FeatureInput[];
  cases: { input: string; expected: string | number }[];
  labIds: string[];
};

function fail(message: string): never {
  console.error("FAIL " + message);
  process.exit(1);
}

/* ------------------------------------------------------------------ */
/* Source 1: curriculum JSON (tracks + complete labs)                   */
/* ------------------------------------------------------------------ */

const prefix = Buffer.from(fs.readFileSync(B64_PATH, "utf8"), "base64").toString("utf8");
const splitAt = prefix.indexOf('"practiceProjects"');
if (splitAt < 0) fail("practiceProjects marker not found in curriculum JSON");
const tracksBlock = JSON.parse(prefix.slice(0, splitAt).replace(/,\s*$/, "") + "}").tracks as any[];

function braceObjects(text: string, starts: RegExp): string[] {
  const out: string[] = [];
  const re = new RegExp(starts.source, "g");
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    let i = m.index;
    let depth = 0;
    let inStr = false;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (inStr) {
        if (c === "\\") j++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}") {
        depth--;
        if (depth === 0) {
          out.push(text.slice(i, j + 1));
          break;
        }
      }
    }
  }
  return out;
}

const jsonLabs: Lab[] = [];
for (const ch of braceObjects(prefix.slice(splitAt), /\{"id":"LAB-\d+"/)) {
  try {
    jsonLabs.push(JSON.parse(ch));
  } catch {
    break;
  }
}
if (jsonLabs.length < 200) fail(`expected many complete labs in the JSON prefix, got ${jsonLabs.length}`);

/* ------------------------------------------------------------------ */
/* Source 2: Extra Challenges PDF text (all 500 labs + project briefs)  */
/* ------------------------------------------------------------------ */

const pdfText = fs.readFileSync(PDF_TEXT_PATH, "utf8");

const BLOCK_RE =
  /LAB-(\d{3}) (.+?) \/ (HTML|CSS|JavaScript|Python|SQL) (\d+)m Done CONCEPT (.+?) TASK (.+?) HINT (.+?) CHECK INPUT OR ACTION EXPECTED RESULT (.+?) My test/g;

type PdfLab = Lab & { raw: string };
const pdfLabs: PdfLab[] = [];
for (const m of pdfText.matchAll(BLOCK_RE)) {
  pdfLabs.push({
    id: `LAB-${m[1]}`,
    n: Number(m[1]),
    minutes: Number(m[4]),
    primaryTrack: LANG_LABEL_TO_TRACK[m[3]],
    title: m[2],
    concept: m[5],
    question: m[6],
    hint: m[7],
    checks: [],
    raw: m[8],
  });
}
if (pdfLabs.length !== 500) fail(`expected 500 PDF labs, got ${pdfLabs.length}`);

/* ---- Project briefs from the PDF ---- */

type ProjectBrief = {
  id: string;
  title: string;
  goal: string;
  slug: string;
  features: Omit<Feature, "route">[];
};

const projectBriefs: ProjectBrief[] = [];
const BRIEF_RE = /ZORA PROJECT BRIEF \/ (APP-\d+) BOOK INDEX \/ 02 (.+?) Select a feature below\./g;
const briefMatches = [...pdfText.matchAll(BRIEF_RE)];
for (let idx = 0; idx < briefMatches.length; idx++) {
  const m = briefMatches[idx];
  const start = (m.index ?? 0) + m[0].length;
  const nextStart = idx + 1 < briefMatches.length ? (briefMatches[idx + 1].index ?? pdfText.length) : pdfText.length;
  const block = pdfText.slice(start, nextStart);
  const appNum = Number(m[1].slice(4));
  const title = PROJECT_TITLES[appNum - 1];
  const slug = PROJECT_SLUGS[appNum - 1];
  let goal = m[2].trim();
  if (goal.startsWith(title)) goal = goal.slice(title.length).trim();
  if (!goal.endsWith(".")) goal += ".";

  const features: ProjectBrief["features"] = [];
  const FEATURE_RE = /(F\d+) \/ (.+?) LAB (\d+)-(\d+) > (.+?)(?=(?:F\d+ \/ )|(?:Final evidence)|\s*$)/g;
  for (const fm of block.matchAll(FEATURE_RE)) {
    const fid = fm[1];
    const name = fm[2].trim();
    const firstLab = Number(fm[3]);
    const rest = fm[5].trim();
    const inputRe = /([A-Za-z][A-Za-z0-9_]*) (-?\d+)\.\.(\d+)/g;
    const inputs: FeatureInput[] = [];
    let firstInputAt = -1;
    for (const im of rest.matchAll(inputRe)) {
      if (firstInputAt < 0) firstInputAt = im.index ?? 0;
      inputs.push({ name: im[1], min: Number(im[2]), max: Number(im[3]) });
    }
    if (firstInputAt < 0) fail(`no inputs found for ${fid}`);
    const rule = rest.slice(0, firstInputAt).trim();
    const inputText = inputs.map((x) => `${x.name} ${x.min}..${x.max}`).join(" / ");
    const tail = rest.slice(firstInputAt + inputText.length).trim();
    const cases: Feature["cases"] = [];
    for (const cm of tail.matchAll(/(-?\d+(?:,-?\d+)?) -> (-?\d+)/g)) {
      cases.push({ input: cm[1], expected: Number(cm[2]) });
    }
    if (cases.length < 3) fail(`expected 3 cases for ${fid}, got ${cases.length} in ${JSON.stringify(tail)}`);
    features.push({
      id: fid,
      feature: name,
      rule,
      inputs,
      cases,
      labIds: Array.from({ length: 10 }, (_, i) => `LAB-${String(firstLab + i).padStart(3, "0")}`),
    });
  }
  if (features.length !== 5) fail(`expected 5 features in ${m[1]}, got ${features.length}`);
  projectBriefs.push({ id: m[1], title, goal, slug, features });
}
if (projectBriefs.length !== 10) fail(`expected 10 project briefs in PDF, got ${projectBriefs.length}`);

/* ---- Split PDF check rows into input / expected ---- */

function splitRow(step: number, row: string): [string, string] {
  const s = row.trim();
  const cut = (idx: number): [string, string] => [s.slice(0, idx).trim(), s.slice(idx).trim()];
  const suffix = (re: RegExp): [string, string] | null => {
    const m = s.match(re);
    if (!m || m.index === undefined) return null;
    return [s.slice(0, m.index).trim(), m[0].trim()];
  };
  let out: [string, string] | null = null;
  switch (step) {
    case 1:
      out =
        suffix(/ (?:form accepts both inputs|[A-Za-z0-9_]+ fails range check|submission blocked)$/);
      break;
    case 2:
      out = suffix(/ (?:two rows, no page overflow|two equal tracks|two \d+px tracks)$/);
      break;
    case 3:
      out = suffix(/ (?:two integers accepted|[A-Za-z0-9_]+ rejected(?: first)?)$/);
      break;
    case 4:
      out = suffix(/ -?\d+$/);
      break;
    case 5:
      out = suffix(/ \d+ rows?(?:, result -?\d+)?$/);
      break;
    case 6:
      out = suffix(/ (?:201 result -?\d+|422, no write|200 result -?\d+)$/);
      break;
    case 7:
      out = suffix(/ (?:display -?\d+|one request|draft retained and result shown once)$/);
      break;
    case 8: {
      // Input is the first bracketed list, expected is the rest.
      if (s.startsWith("[")) {
        let depth = 0;
        let end = -1;
        for (let i = 0; i < s.length; i++) {
          if (s[i] === "[") depth++;
          else if (s[i] === "]") {
            depth--;
            if (depth === 0) {
              end = i + 1;
              break;
            }
          }
        }
        if (end > 0) out = [s.slice(0, end).trim(), s.slice(end).trim()];
      }
      break;
    }
    case 9: {
      for (const key of [" one result announcement with ", " error link reaches ", " submit and retry both reachable"]) {
        const idx = s.indexOf(key);
        if (idx >= 0) {
          out = [s.slice(0, idx).trim(), s.slice(idx).trim()];
          break;
        }
      }
      if (!out) out = suffix(/ (?:submit and retry both reachable|one result announcement with .*)$/);
      break;
    }
    case 10:
      for (const key of [" 3 results in insertion order ", " 0 matching rows", " focus and retry visible, no page overflow"]) {
        const idx = s.indexOf(key);
        if (idx >= 0) {
          out = [s.slice(0, idx).trim(), s.slice(idx).trim()];
          break;
        }
      }
      break;
  }
  if (!out || !out[0] || !out[1]) fail(`cannot split check row (step ${step}): ${JSON.stringify(s)}`);
  // Step 4 (Business rule) keeps its numeric result as a number like the JSON source.
  // Other steps keep the expected text exactly as written, even when it is a numeral.
  if (step === 4 && /^-?\d+$/.test(out[1])) return [out[0], Number(out[1]) as unknown as string];
  return [out[0], out[1]];
}

function parseRawChecks(step: number, raw: string): Check[] {
  const m = raw.match(/^Example (.+?) Test 1 (.+?) Test 2 (.+)$/s);
  if (!m) fail(`cannot parse check rows: ${JSON.stringify(raw)}`);
  const rows = [m[1], m[2], m[3]];
  return rows.map((row) => {
    const [input, expected] = splitRow(step, row);
    return { input, expected };
  });
}

/* Validate the PDF parser against the 264 labs that came from the JSON. */
let splitMismatches = 0;
for (const jl of jsonLabs) {
  const pl = pdfLabs[jl.n - 1];
  if (!pl) fail(`missing PDF lab for ${jl.id}`);
  let parsed: Check[];
  try {
    parsed = parseRawChecks(((jl.n - 1) % 10) + 1, pl.raw);
  } catch (error) {
    fail(`lab ${jl.id}: ${(error as Error).message}`);
  }
  if (JSON.stringify(parsed) !== JSON.stringify(jl.checks)) {
    splitMismatches++;
    if (splitMismatches <= 8) {
      console.error(`MISMATCH ${jl.id} step ${((jl.n - 1) % 10) + 1}`);
      console.error("  json  ", JSON.stringify(jl.checks));
      console.error("  parsed", JSON.stringify(parsed));
    }
  }
}
if (splitMismatches > 0) fail(`${splitMismatches} check split mismatches against JSON labs`);

/* ------------------------------------------------------------------ */
/* Assemble projects and labs                                          */
/* ------------------------------------------------------------------ */

const projects: any[] = projectBriefs.map((brief, pi) => {
  const features: Feature[] = brief.features.map((f) => {
    const step6 = pdfLabs[Number(f.labIds[0]) - 1 + 5];
    const routeMatch = step6 ? step6.question.match(/\/api\/[A-Za-z0-9_\-/]+/) : null;
    return { ...f, route: routeMatch ? routeMatch[0] : "" };
  });
  return {
    id: brief.id,
    slug: brief.slug,
    title: brief.title,
    goal: brief.goal,
    order: pi + 1,
    features,
  };
});

const labs: (Lab & Record<string, unknown>)[] = pdfLabs.map((pl) => {
  const featureIdx = Math.floor((pl.n - 1) / 10);
  const projectIdx = Math.floor(featureIdx / 5);
  const project = projects[projectIdx];
  const feature = project.features[featureIdx % 5];
  // JSON title includes the feature name prefix ("Study time / Input form").
  const json = jsonLabs[pl.n - 1];
  const title = json ? json.title : `${feature.feature} / ${pl.title}`;
  const checks = parseRawChecks(((pl.n - 1) % 10) + 1, pl.raw);
  return {
    id: pl.id,
    n: pl.n,
    minutes: pl.minutes,
    primaryTrack: pl.primaryTrack,
    title,
    concept: pl.concept,
    question: pl.question,
    hint: pl.hint,
    checks,
    projectId: project.id,
    projectTitle: project.title,
    projectGoal: project.goal,
    projectSlug: project.slug,
    featureId: feature.id,
    featureName: feature.feature,
    featureRule: feature.rule,
    featureRoute: feature.route,
    featureInputs: feature.inputs,
    featureCases: feature.cases,
  };
});

// Keep JSON fields that are not in the PDF (none for labs today) and verify
// the two sources agree on every shared field for labs 1..264.
for (const jl of jsonLabs) {
  const out = labs[jl.n - 1];
  for (const key of ["id", "n", "minutes", "primaryTrack", "title", "concept", "question", "hint", "checks"] as const) {
    if (JSON.stringify(out[key]) !== JSON.stringify(jl[key])) {
      fail(`JSON/PDF field mismatch on ${jl.id}.${key}`);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Tracks (from JSON, untouched)                                       */
/* ------------------------------------------------------------------ */

const tracks = tracksBlock.map((t: any) => ({
  id: t.track,
  language: t.language,
  path: t.path,
  focus: t.focus,
  sourcePage: t.sourcePage,
  setup: t.setup,
  units: t.units,
  fixtures: t.fixtures ?? null,
  tasks: t.tasks,
}));

/* ------------------------------------------------------------------ */
/* Validation                                                          */
/* ------------------------------------------------------------------ */

const report: string[] = [];
if (tracks.length !== 17) fail(`expected 17 tracks, got ${tracks.length}`);
const allIds = new Set<string>();
let langTasks = 0;
let langChecks = 0;
for (const t of tracks) {
  if (t.tasks.length !== 100) fail(`${t.id} has ${t.tasks.length} tasks`);
  if (t.units?.length !== 10) fail(`${t.id} has ${t.units?.length} units`);
  for (const task of t.tasks) {
    if (allIds.has(task.id)) fail(`duplicate id ${task.id}`);
    allIds.add(task.id);
    if (!task.title || !task.concept || !task.question || !task.hint) fail(`empty text in ${task.id}`);
    if (!Array.isArray(task.checks) || task.checks.length !== 3) fail(`${task.id} has ${task.checks?.length} checks`);
    langTasks++;
    langChecks += task.checks.length;
  }
}
if (langTasks !== 1700) fail(`expected 1700 language tasks, got ${langTasks}`);
if (langChecks !== 5100) fail(`expected 5100 language checks, got ${langChecks}`);

const featureCount = projects.reduce((sum, p) => sum + p.features.length, 0);
let labChecks = 0;
for (const lab of labs) {
  if (allIds.has(lab.id)) fail(`duplicate id ${lab.id}`);
  allIds.add(lab.id);
  if (!lab.title || !lab.concept || !lab.question || !lab.hint) fail(`empty text in ${lab.id}`);
  if (lab.checks.length !== 3) fail(`${lab.id} has ${lab.checks.length} checks`);
  labChecks += lab.checks.length;
}
const totalChecks = langChecks + labChecks;
const requiredIds = new Set<string>();
for (const t of tracks) if (REQUIRED_TRACKS.includes(t.id)) for (const task of t.tasks) requiredIds.add(task.id);
for (const lab of labs) requiredIds.add(lab.id);
const scopedTracks = tracks.filter((t) => REQUIRED_TRACKS.includes(t.id)).map((t) => t.id);

if (projects.length !== 10) fail(`expected 10 projects, got ${projects.length}`);
if (featureCount !== 50) fail(`expected 50 features, got ${featureCount}`);
if (labs.length !== 500) fail(`expected 500 labs, got ${labs.length}`);
if (allIds.size !== 2200) fail(`expected 2200 unique ids, got ${allIds.size}`);
if (totalChecks !== 6600) fail(`expected 6600 checks, got ${totalChecks}`);
if (requiredIds.size !== 1000) fail(`expected 1000 required ids, got ${requiredIds.size}`);
for (const id of scopedTracks) {
  const count = tracks.find((t) => t.id === id)!.tasks.length;
  if (count !== 100) fail(`required track ${id} has ${count} tasks`);
}
for (const p of projects) {
  for (const f of p.features) {
    if (f.labIds.length !== 10) fail(`${f.id} has ${f.labIds.length} lab ids`);
    if (!f.rule) fail(`${f.id} has no rule`);
    if (f.inputs.length < 2) fail(`${f.id} has ${f.inputs.length} inputs`);
  }
}

/* Write outputs (stable key order, no timestamps so re-runs are byte-identical). */
fs.mkdirSync(OUT_DIR, { recursive: true });
const write = (name: string, value: unknown) => {
  fs.writeFileSync(path.join(OUT_DIR, name), JSON.stringify(value) + "\n", "utf8");
};
write("tracks.json", tracks);
write("projects.json", projects);
write("labs.json", labs);

report.push(`tracks: ${tracks.length}`);
report.push(`language tasks: ${langTasks} (unique ${langTasks})`);
report.push(`projects: ${projects.length}, features: ${featureCount}, labs: ${labs.length}`);
report.push(`unique ids: ${allIds.size}`);
report.push(`checks: ${totalChecks} (language ${langChecks} + labs ${labChecks})`);
report.push(`required ids: ${requiredIds.size} = ${scopedTracks.join("+")} (${scopedTracks.length * 100}) + LAB-001..LAB-500`);
report.push(`pdf-vs-json lab check mismatches: ${splitMismatches}`);
console.log("OK imported curriculum");
console.log(report.map((line) => "  - " + line).join("\n"));
