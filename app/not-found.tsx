import Link from "next/link";
import { AuthShell } from "@/frontend/components/AuthShell";
import { Button, Panel } from "@/frontend/components/ui";

export default function NotFound() {
  return (
    <AuthShell>
      <Panel className="mx-auto max-w-lg p-6 text-center">
        <p className="caption-3 text-dim">404</p>
        <h1 className="heading-5 mt-2">This page is outside the map</h1>
        <p className="body-6 mt-2 text-muted">
          The link may be old or mistyped. Your progress is safe on this device.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/dashboard">
            <Button size="md">Go to dashboard</Button>
          </Link>
          <Link href="/quests">
            <Button size="md" variant="secondary">
              Quest log
            </Button>
          </Link>
        </div>
      </Panel>
    </AuthShell>
  );
}
