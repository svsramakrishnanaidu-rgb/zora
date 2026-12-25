import { redirect } from "next/navigation";
import { AppShell } from "@/frontend/components/AppShell";
import { TrackView } from "@/frontend/components/learn/TrackView";
import { isArchivedTrack } from "@/packages/curriculum/v2/engine";

export default async function LearnTrackPage({ params }: { params: Promise<{ track: string }> }) {
  const { track } = await params;
  if (isArchivedTrack(decodeURIComponent(track))) redirect("/learn");
  return (
    <AppShell wide>
      <TrackView />
    </AppShell>
  );
}
