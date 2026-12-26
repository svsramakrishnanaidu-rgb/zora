/**
 * Production smoke check with public examples only. Run the complete private
 * suite locally with bun tests/integration/verify-grading-400.ts.
 * Usage: bun tests/e2e/verify-production.ts [--concurrency=4]
 */
import { saveArtifact } from "../../scripts/save-artifact.mjs";
import { performance } from "node:perf_hooks";

const BASE = "https://zora-snowy.vercel.app";
const args = process.argv.slice(2);
const concurrency = Math.max(1, Number(args.find((a) => a.startsWith("--concurrency="))?.split("=")[1] ?? "4"));

// Public examples from tests/integration/verify-grading.ts.
const refs: Record<string, {code: string; starter: string}> = {
  "HTML-001": {
    code: '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Study log</title></head><body><p>Seven notes from this week.</p></body></html>',
    starter: "<!doctype html><title>Other</title><body>My desk</body>",
  },
  "CSS-001": { code: "p { color: blue; }", starter: "h1 { color: blue; }" },
  "TS-001": {
    code: 'export function formatTicket(name: string): string { return "Ticket - " + name; }',
    starter: 'export function formatTicket(name: string): string { return name; }',
  },
  "SQL-001": { code: "SELECT id FROM products ORDER BY id;", starter: "SELECT name FROM products ORDER BY id;" },
};
const ids = Object.keys(refs).sort();

type CheckOutcome = {
  status: number;
  body: { status?: string; message?: string; results?: unknown[]; ok?: boolean; kind?: string; runner?: string };
  ms: number;
};

async function post(path: string, payload: unknown): Promise<CheckOutcome> {
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const started = performance.now();
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 55000);
      const response = await fetch(`${BASE}${path}`, {
        method: "POST",
        redirect: "error",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const text = await response.text();
      let body: CheckOutcome["body"] = {};
      try {
        body = JSON.parse(text);
      } catch {
        body = { message: text.slice(0, 200) };
      }
      if (response.status >= 500 && attempt < 2) {
        await new Promise((r) => setTimeout(r, 1000));
        continue;
      }
      return { status: response.status, body, ms: Number((performance.now() - started).toFixed(1)) };
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  return { status: 0, body: { message: lastError }, ms: 0 };
}

type TaskOutcome = {
  id: string;
  track: string;
  correctPassed: boolean;
  incorrectRejected: boolean;
  probesTotal: number;
  probesRejected: number;
  ms: number;
  errors: string[];
};

async function main() {
  const healthResponse = await fetch(`${BASE}/api/health/grading?deep=1`, { signal: AbortSignal.timeout(55000) }).catch(
    (error) => ({ ok: false, status: 0, text: async () => String(error) }) as unknown as Response,
  );
  const healthStatus = healthResponse.status;
  let health: unknown = null;
  try {
    health = { ok: JSON.parse(await healthResponse.text())?.ok === true };
  } catch {
    health = { ok: false };
  }

  const outcomes: TaskOutcome[] = [];
  let next = 0;
  async function worker() {
    for (;;) {
      const index = next++;
      if (index >= ids.length) return;
      const id = ids[index];
      const track = id.split("-")[0];
      const ref = refs[id];
      const errors: string[] = [];
      let correctPassed = false;
      let incorrectRejected = true;
      let probesTotal = 0;
      let probesRejected = 0;
      let ms = 0;
      try {
        const good = await post("/api/curriculum/check", { taskId: id, code: ref.code });
        ms = good.ms;
        correctPassed = good.status === 200 && good.body.status === "passed";
        if (!correctPassed) errors.push(`reference: HTTP ${good.status}`.slice(0, 240));
        const probes: { name: string; code: string }[] = [{ name: "starter", code: ref.starter }];
        if (track === "TS") probes.push({ name: "syntax-error", code: "export function ( {\n" });
        for (const probe of probes) {
          probesTotal += 1;
          const bad = await post("/api/curriculum/check", { taskId: id, code: probe.code });
          if (bad.status === 200 && bad.body.status === "failed") {
            probesRejected += 1;
          } else {
            incorrectRejected = false;
            errors.push(`${probe.name}: HTTP ${bad.status}`.slice(0, 240));
          }
        }
      } catch (error) {
        correctPassed = false;
        incorrectRejected = false;
        errors.push(String(error).slice(0, 240));
      }
      outcomes.push({ id, track, correctPassed, incorrectRejected, probesTotal, probesRejected, ms, errors });
      if (outcomes.length % 20 === 0) console.log(`production progress ${outcomes.length}/${ids.length}`);
      if (errors.length > 0) console.log(`FAIL ${id}: ${errors.join(" ; ")}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  outcomes.sort((a, b) => a.id.localeCompare(b.id));

  const runSamples: Record<string, unknown> = {};
  for (const id of ids) {
    const run = await post("/api/curriculum/run", { taskId: id, code: refs[id].code });
    runSamples[id] = { status: run.status, ok: run.body.ok === true };
  }

  const trackNames = ["HTML", "CSS", "TS", "SQL"];
  const tracks: Record<string, unknown> = {};
  for (const track of trackNames) {
    const list = outcomes.filter((o) => o.track === track);
    const correct = list.filter((o) => o.correctPassed).length;
    const incorrectProbes = list.reduce((n, o) => n + o.probesTotal, 0);
    const rejectedProbes = list.reduce((n, o) => n + o.probesRejected, 0);
    const latencies = list.map((o) => o.ms).sort((a, b) => a - b);
    tracks[track] = {
      tasks: list.length,
      correctPassed: correct,
      correctTotal: list.length,
      incorrectProbes,
      incorrectRejected: rejectedProbes,
      tasksWithAllProbesRejected: list.filter((o) => o.incorrectRejected).length,
      falsePositives: incorrectProbes - rejectedProbes,
      falseNegatives: list.length - correct,
      latencyMs: {
        avg: Number((latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length)).toFixed(1)),
        p50: latencies[Math.max(0, Math.ceil(0.5 * latencies.length) - 1)] ?? 0,
        p95: latencies[Math.max(0, Math.ceil(0.95 * latencies.length) - 1)] ?? 0,
        max: latencies[latencies.length - 1] ?? 0,
      },
    };
  }

  const correctPassed = outcomes.filter((o) => o.correctPassed).length;
  const incorrectTotal = outcomes.reduce((n, o) => n + o.probesTotal, 0);
  const incorrectRejected = outcomes.reduce((n, o) => n + o.probesRejected, 0);
  const failures = outcomes.flatMap((o) => o.errors.map((detail) => ({ id: o.id, detail })));
  const report = {
    generatedAt: new Date().toISOString(),
    productionUrl: BASE,
    verifiedCommit: process.env.VERIFIED_DEPLOYMENT_SHA ?? null,
    health: { httpStatus: healthStatus, body: health },
    runCode: runSamples,
    totals: {
      tasks: outcomes.length,
      correctPassed,
      correctTotal: outcomes.length,
      incorrectRejected,
      incorrectTotal,
      totalSubmissions: outcomes.length + incorrectTotal,
      falsePositives: incorrectTotal - incorrectRejected,
      falseNegatives: outcomes.length - correctPassed,
    },
    tracks,
    failures,
    notes: {
      noSession: "Requests had no session cookie, so no XP, levels or account history were changed.",
      references: "Public smoke fixtures only. This report does not represent the 400-task local suite.",
    },
  };
  await saveArtifact("docs/production-verification-report.json", JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.totals));
  console.log(JSON.stringify(tracks));
  console.log(`health=${healthStatus} runCode=${JSON.stringify(runSamples)} failures=${failures.length}`);
  if (failures.length > 0 || healthStatus !== 200) process.exit(1);
}

main().catch((error) => {
  console.error("verify-production crashed:", error);
  process.exit(1);
});
