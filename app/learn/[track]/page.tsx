import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { TrackView } from "@/components/learn/TrackView";
import { isArchivedTrack } from "@/lib/curriculum/v2/engine";

export default async function LearnTrackPage({ params }: { params: Promise<{ track: string }> }) {
  const { track } = await params;
  if (isArchivedTrack(decodeURIComponent(track))) redirect("/learn");
  return (
    <AppShell wide>
      <TrackView />
    </AppShell>
  );
}
