"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Panel, Button } from "@/frontend/components/ui";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // The server logs the full error. The browser keeps the message short.
    console.error("page_error", error.digest ?? error.message);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg items-center px-4">
      <Panel className="w-full p-6 text-center">
        <p className="caption-3 text-dim">Something broke</p>
        <h1 className="heading-5 mt-2">This page could not finish loading</h1>
        <p className="body-6 mt-2 text-muted">
          Your saved progress is safe. Try again, or go back to the dashboard.
        </p>
        {error.digest ? <p className="caption-5 mt-2 text-dim">Reference: {error.digest}</p> : null}
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button size="md" onClick={() => reset()}>
            Try again
          </Button>
          <Link href="/dashboard">
            <Button size="md" variant="secondary">
              Dashboard
            </Button>
          </Link>
        </div>
      </Panel>
    </main>
  );
}
