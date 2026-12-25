import { NextResponse } from "next/server";
import { listTrackMeta, getTrackTasks, getCatalogSummary } from "@/backend/curriculum/server";

export const runtime = "nodejs";

export async function GET() {
  const tracks = listTrackMeta();
  const tasks = tracks.flatMap((track) => {
    const full = getTrackTasks(track.id);
    if (!full) return [];
    return full.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      track: track.id,
      trackLabel: track.language,
      n: task.n,
      minutes: task.minutes,
    }));
  });
  const summary = getCatalogSummary();
  const labs = summary.labs.map((lab) => ({
    id: lab.id,
    n: lab.n,
    title: lab.title,
    projectTitle: lab.projectTitle,
    primaryTrack: lab.primaryTrack,
    minutes: lab.minutes,
  }));

  return NextResponse.json(
    { tracks: tracks.map(({ id, language, path, total }) => ({ id, language, path, total })), tasks, labs },
    { headers: { "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=600" } },
  );
}