/**
 * Moves the removed PL/SQL (PLS) and T-SQL (TSQL) tracks out of active
 * tracks.json into archive data. Learner progress data is not touched.
 */
import fs from "node:fs";
import path from "node:path";

const dataDir = "packages/curriculum/v2/data";
const archiveDir = path.join(dataDir, "archive");
const tracksPath = path.join(dataDir, "tracks.json");
const tracks = JSON.parse(fs.readFileSync(tracksPath, "utf8")) as { id: string; tasks: unknown[] }[];
const removed = tracks.filter((track) => track.id === "PLS" || track.id === "TSQL");
if (removed.length !== 2) {
  throw new Error(`Expected 2 removed tracks, found ${removed.length}`);
}
fs.mkdirSync(archiveDir, { recursive: true });
fs.writeFileSync(
  path.join(archiveDir, "removed-tracks.json"),
  JSON.stringify({ archivedAt: "2026-12-20", reason: "PL/SQL and T-SQL removed from the active curriculum", tracks: removed }, null, 2),
);
const active = tracks.filter((track) => track.id !== "PLS" && track.id !== "TSQL");
fs.writeFileSync(tracksPath, JSON.stringify(active));
console.log(`archived=${removed.map((t) => `${t.id}:${t.tasks.length}`).join(",")} activeTracks=${active.length} activeTasks=${active.reduce((n, t) => n + t.tasks.length, 0)}`);
