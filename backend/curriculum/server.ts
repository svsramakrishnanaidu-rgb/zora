/**
 * Server-only access to the imported curriculum. Task bodies never reach the
 * browser in bulk: pages ask for one task at a time through the API.
 */
import "server-only";
import tracksJson from "../../packages/curriculum/v2/data/tracks.json";
import labsJson from "../../packages/curriculum/v2/data/labs.json";
import projectsJson from "../../packages/curriculum/v2/data/projects.json";

export type TrackUnit = { number: number; title: string; focus: string };

export type TrackTaskRecord = {
  id: string;
  n: number;
  unit?: number;
  page?: number;
  minutes: number;
  kind?: string;
  title: string;
  concept: string;
  question: string;
  hint: string;
  checks: { input: string; expected: string | number }[];
  syntax?: string;
  difficulty?: string;
  learningObjective?: string;
  example?: string;
  expectedOutput?: string;
  starterCode?: string;
  previewMarkup?: string;
  curriculumVersion?: number;
  exerciseVersion?: string;
  xpReward?: number;
  freeHints?: number;
  sqlMode?: string;
};

export type TrackSetup = {
  tools: string;
  run: string;
  sample: string;
  explanation: string;
  tip: string;
  reference: string;
};

export type TrackRecord = {
  id: string;
  language: string;
  path: string;
  focus: string;
  sourcePage?: number;
  setup: TrackSetup;
  units: TrackUnit[];
  fixtures?: unknown;
  tasks: TrackTaskRecord[];
};

export type LabRecord = {
  id: string;
  n: number;
  minutes: number;
  primaryTrack: string;
  title: string;
  concept: string;
  question: string;
  hint: string;
  checks: { input: string; expected: string | number }[];
  projectId: string;
  projectTitle: string;
  projectGoal: string;
  projectSlug: string;
  featureId: string;
  featureName: string;
  featureRule: string;
  featureRoute: string;
  featureInputs: { name: string; min: number; max: number }[];
  featureCases: { input: string; expected: string | number }[];
};

const tracks = tracksJson as unknown as TrackRecord[];
const labs = labsJson as unknown as LabRecord[];
const projects = projectsJson as unknown as {
  id: string;
  slug: string;
  title: string;
  goal: string;
  order: number;
  features: {
    id: string;
    feature: string;
    route: string;
    rule: string;
    inputs: { name: string; min: number; max: number }[];
    cases: { input: string; expected: string | number }[];
    labIds: string[];
  }[];
}[];

export function listTrackMeta() {
  return tracks.map((t) => ({
    id: t.id,
    language: t.language,
    path: t.path,
    focus: t.focus,
    units: t.units,
    setup: t.setup,
    total: t.tasks.length,
  }));
}

function buildTrackTasks(track: TrackRecord) {
  return {
    id: track.id,
    language: track.language,
    units: track.units,
    tasks: track.tasks.map((task) => ({
      id: task.id,
      n: task.n,
      unit: task.unit ?? 1,
      title: task.title,
      minutes: task.minutes,
      kind: task.kind ?? "program",
    })),
  };
}

const trackTasksCache = new Map<string, ReturnType<typeof buildTrackTasks>>();

/** Static catalog view; built once per track and reused across requests. */
export function getTrackTasks(trackId: string) {
  const cached = trackTasksCache.get(trackId);
  if (cached) return cached;
  const track = tracks.find((t) => t.id === trackId);
  if (!track) return null;
  const view = buildTrackTasks(track);
  trackTasksCache.set(trackId, view);
  return view;
}

export function getTrackTask(trackId: string, n: number) {
  const track = tracks.find((t) => t.id === trackId);
  if (!track) return null;
  if (!Number.isInteger(n) || n < 1 || n > track.tasks.length) return null;
  const task = track.tasks[n - 1];
  const unit = track.units.find((u) => u.number === task.unit) ?? null;
  const firstN = task.n;
  return {
    kind: "track" as const,
    track: {
      id: track.id,
      language: track.language,
      path: track.path,
      focus: track.focus,
      setup: track.id === "TS" ? tsFunctionSetup(track.setup) : track.setup,
      units: track.units,
    },
    unit,
    total: track.tasks.length,
    first: firstN === 1,
    task,
  };
}

/** TypeScript tasks export functions, so the shared track note explains function calls. */
function tsFunctionSetup(setup: TrackSetup): TrackSetup {
  return {
    ...setup,
    run: "Write the exported function shown in the task. Run Code calls it with the input you enter, such as formatTicket(Dev). Check Answer compiles strict TypeScript and runs every public and hidden test.",
    sample: "export function add(n: number): number {\n  return n + 2;\n}\n\n// Run Code input: add(6)\n// Returned output: 8",
    explanation:
      "Type annotations describe each argument and the return value. Run Code returns the real value from your exported function. It never awards XP and never shows hidden tests.",
  };
}

export function getLab(n: number) {
  if (!Number.isInteger(n) || n < 1 || n > labs.length) return null;
  const lab = labs[n - 1];
  return { kind: "lab" as const, total: labs.length, lab };
}

function buildCatalogSummary() {
  return {
    tracks: listTrackMeta().map((t) => ({ id: t.id, language: t.language, path: t.path, focus: t.focus, total: t.total })),
    projects: projects.map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      goal: p.goal,
      order: p.order,
      features: p.features.map((f) => ({
        id: f.id,
        feature: f.feature,
        route: f.route,
        rule: f.rule,
        inputs: f.inputs,
        cases: f.cases,
        labIds: f.labIds,
      })),
    })),
    labs: labs.map((l) => ({
      id: l.id,
      n: l.n,
      title: l.title,
      minutes: l.minutes,
      primaryTrack: l.primaryTrack,
      projectId: l.projectId,
      projectTitle: l.projectTitle,
      featureId: l.featureId,
      featureName: l.featureName,
    })),
  };
}

let catalogSummaryCache: ReturnType<typeof buildCatalogSummary> | null = null;

/** Catalog metadata is static; build the summary once per server process. */
export function getCatalogSummary() {
  if (!catalogSummaryCache) catalogSummaryCache = buildCatalogSummary();
  return catalogSummaryCache;
}
