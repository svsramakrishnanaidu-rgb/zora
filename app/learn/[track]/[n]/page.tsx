import { redirect } from "next/navigation";
import { AppShell } from "@/frontend/components/AppShell";
import { TrackView } from "@/frontend/components/learn/TrackView";
import { isArchivedTrack } from "@/packages/curriculum/v2/engine";

export default async function LearnTrackNumberPage({ params }: { params: Promise<{ track: string; n: string }> }) {
  const { track, n } = await params;
  if (isArchivedTrack(decodeURIComponent(track))) redirect("/learn");
  const value = Number(n);
  return (
    <AppShell wide>
      <TrackView fixedN={Number.isInteger(value) && value >= 1 && value <= 100 ? value : 1} />
    </AppShell>
  );
}
