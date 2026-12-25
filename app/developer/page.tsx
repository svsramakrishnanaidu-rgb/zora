import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Panel } from "@/frontend/components/ui";

export const metadata = {
  title: "Developer guide · zora",
  robots: { index: false, follow: true },
};

const ENV_ROWS: { name: string; need: string; purpose: string }[] = [
  { name: "DATABASE_URL", need: "Account features", purpose: "PostgreSQL connection string. Needed for sign in, sessions and account data." },
  { name: "NEXT_PUBLIC_SITE_URL", need: "Public site", purpose: "Public origin used for canonical links, sitemap and Open Graph tags." },
  { name: "GEMINI_API_KEY", need: "Live mentor", purpose: "Professor Zora provider key. Read on the server only." },
  { name: "GROQ_API_KEY", need: "Live mentor", purpose: "Second Professor Zora provider key. Read on the server only." },
  { name: "EXECUTION_API_URL", need: "Compiled runners", purpose: "Piston-compatible isolated code service for Java, C++ and other compiled tracks." },
];

export default function DeveloperGuidePage() {
  return (
    <AppShell>
      <p className="caption-4 tracking-[0.14em] text-cyan uppercase">For operators</p>
      <h1 className="heading-4 mt-1">Developer guide</h1>
      <p className="body-3 mt-2 max-w-[680px] text-muted">
        How to run zora and connect optional services. Keys go in server environment variables only. Never put a key in
        client code, and never commit an env file.
      </p>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        <Panel className="p-5">
          <h2 className="title-1">Run locally</h2>
          <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-abyss p-3 font-mono text-xs text-[#c8d6ec]">{`bun install
bun run dev:bun
# open http://127.0.0.1:3000

# checks
bun run typecheck
bun run build
bun run verify:v2
bun run verify:quests`}</pre>
        </Panel>
        <Panel className="p-5">
          <h2 className="title-1">Optional services</h2>
          <p className="caption-2 mt-2 text-muted">
            The site works without these. Each one turns on a feature and shows a clear message when it is missing.
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            <li>PostgreSQL for accounts. Run <code className="font-mono text-xs text-ink">bun run db:migrate</code> with <code className="font-mono text-xs text-ink">DATABASE_URL</code> set.</li>
            <li>Gemini or Groq keys for live Professor Zora answers. Without keys, the local guide answers from lesson text.</li>
            <li>A Piston-compatible execution service for compiled languages. Without it, Java and C++ stay off and no result is invented.</li>
          </ul>
        </Panel>
      </div>

      <Panel className="mt-3 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line text-xs tracking-[0.12em] text-dim uppercase">
              <tr>
                <th className="px-4 py-2.5">Variable</th>
                <th className="px-4 py-2.5">Needed for</th>
                <th className="px-4 py-2.5">Purpose</th>
              </tr>
            </thead>
            <tbody>
              {ENV_ROWS.map((row) => (
                <tr key={row.name} className="border-b border-line-soft last:border-0">
                  <td className="px-4 py-2.5 font-mono text-xs text-ink">{row.name}</td>
                  <td className="px-4 py-2.5 text-muted">{row.need}</td>
                  <td className="px-4 py-2.5 text-muted">{row.purpose}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="caption-2 mt-3 text-muted">
        See also <Link href="/privacy" className="text-cyan underline underline-offset-4">Privacy</Link> and{" "}
        <Link href="/help" className="text-cyan underline underline-offset-4">Help</Link>.
      </p>
    </AppShell>
  );
}
