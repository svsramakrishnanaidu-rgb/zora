export default function Loading() {
  return (
    <div className="min-h-dvh bg-void px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading">
      <div className="mx-auto max-w-[1180px] space-y-4">
        <div className="h-4 w-28 animate-pulse rounded bg-panel" />
        <div className="h-10 w-64 animate-pulse rounded bg-panel" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-32 animate-pulse rounded-2xl border border-line-soft bg-panel/60" />
          ))}
        </div>
        <div className="h-4 w-40 animate-pulse rounded bg-panel" />
        <div className="h-24 animate-pulse rounded-2xl border border-line-soft bg-panel/60" />
      </div>
      <p className="sr-only">Loading content</p>
    </div>
  );
}
