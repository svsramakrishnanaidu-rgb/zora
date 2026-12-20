"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#070a12", color: "#f8fafc", fontFamily: "sans-serif", margin: 0 }}>
        <main style={{ maxWidth: 520, margin: "15vh auto", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>zora hit a problem</h1>
          <p style={{ color: "#aab8cf", lineHeight: 1.6 }}>
            The page could not load. Saved progress in this browser is not lost.
            {error.digest ? ` Reference: ${error.digest}.` : ""}
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: 16,
              padding: "10px 18px",
              borderRadius: 10,
              border: 0,
              background: "#00bfff",
              color: "#03212b",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
