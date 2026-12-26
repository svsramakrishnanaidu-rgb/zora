"use client";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ background: "#100810", color: "#ffffff", fontFamily: "sans-serif", margin: 0 }}>
        <main style={{ maxWidth: 520, margin: "15vh auto", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>zora hit a problem</h1>
          <p style={{ color: "#d5c7e4", lineHeight: 1.6 }}>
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
              background: "linear-gradient(120deg, #800020, #d90c44)",
              color: "#ffffff",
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
