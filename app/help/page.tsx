import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Badge, Panel } from "@/frontend/components/ui";
import { CopyButton } from "@/frontend/components/CopyButton";

export const metadata = {
  title: "Help · zora",
};

export default function HelpPage() {
  return (
    <AppShell>
      <h1 className="heading-4">Help and setup</h1>
      <p className="body-3 mt-2 max-w-[680px] text-muted">
        zora runs on Next.js. Progress is saved in this browser. These pages explain what runs today and what still needs
        a service or a key.
      </p>

      <div className="mt-6 grid gap-3 md:grid-cols-2">
        <Panel className="p-5">
          <Badge tone="mint">Works now</Badge>
          <h2 className="title-1 mt-2">Quests and grading</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-muted">
            <li>JavaScript runs in a sandboxed frame with a 2.5 second limit.</li>
            <li>HTML is parsed and real elements, text and attributes are checked.</li>
            <li>CSS is applied to a real article and computed styles are measured.</li>
            <li>Hidden cases report pass or fail without showing their values.</li>
            <li>XP is granted once per quest. Drafts save as you type.</li>
          </ul>
        </Panel>

        <Panel className="p-5">
          <Badge tone="gold">Needs a key</Badge>
          <h2 className="title-1 mt-2">Live AI mentor</h2>
          <p className="body-6 mt-2 text-muted">
            One server gateway serves the mentor. It tries these providers in order: Groq, Gemini, OpenRouter, Z.AI, NVIDIA,
            Cloudflare, xAI, a custom endpoint, then Ollama. Add only the keys you have. A failing provider is skipped and a
            clear status appears. No key is ever sent to the browser.
          </p>
          <p className="caption-5 mt-2 text-dim">Server operators can find the setup steps in the <Link href="/developer" className="text-cyan underline underline-offset-4">developer guide</Link>. The key stays on the server. The browser never sees it.</p>
        </Panel>

        <Panel className="p-5">
          <Badge tone="mint">Runs now</Badge>
          <h2 className="title-1 mt-2">Python and SQL</h2>
          <p className="body-6 mt-2 text-muted">
            The playground runs Python with Pyodide and SQL with sql.js, both inside the browser. No quest uses them yet, so
            quest grading stays on JavaScript, HTML and CSS.
          </p>
        </Panel>

        <Panel className="p-5">
          <Badge tone="gold">Needs a service</Badge>
          <h2 className="title-1 mt-2">Java and C++</h2>
          <p className="body-6 mt-2 text-muted">
            Learner code must never run on the app server. Point the server at an isolated, Piston compatible code service.
            Until then, the playground shows a clear not-connected message and no result is invented.
          </p>
          <p className="caption-5 mt-2 text-dim">Until the service is ready, Java and C++ stay disabled in the playground. Use JavaScript, Python, SQL or the web preview now. Server setup is in the <Link href="/developer" className="text-cyan underline underline-offset-4">developer guide</Link>.</p>
        </Panel>

        <Panel className="p-5">
          <Badge tone="mint">Works now</Badge>
          <h2 className="title-1 mt-2">Accounts and progress</h2>
          <p className="body-6 mt-2 text-muted">
            Email sign in, sessions, device list, password reset, data export and account deletion work on the local database.
            Quest wins still live in this browser. Moving them into the account comes next.
          </p>
          <div className="mt-3 flex gap-3 text-sm">
            <Link href="/login" className="text-cyan underline underline-offset-4">Sign in</Link>
            <Link href="/register" className="text-cyan underline underline-offset-4">Create account</Link>
          </div>
        </Panel>
      </div>

      <section className="mt-6" aria-labelledby="faq-title">
        <h2 id="faq-title" className="heading-5">
          Questions
        </h2>
        <p className="caption-2 mt-1 text-muted">Last updated 13 December 2026.</p>
        <div className="mt-3 space-y-2">
          {[
            {
              q: "Where is my progress stored?",
              a: "Wins, drafts and reflections are in this browser. Signing in does not move them yet. The account stores your profile and session only.",
            },
            {
              q: "Do I need an AI key?",
              a: "No. Without a key Professor Zora answers from the lesson text and labels itself as the local guide. Live answers need one provider key on the server.",
            },
            {
              q: "Which languages run in the browser?",
              a: "JavaScript, HTML, CSS, TypeScript, Python and SQL run here. Java and C++ need a separate code service.",
            },
            {
              q: "Is any tracking loaded?",
              a: "No. There are no analytics or advertising scripts. Your cookie choice is saved on this device only.",
            },
            {
              q: "Can I use a keyboard only?",
              a: "Yes. Press Ctrl or Cmd with K for search, Tab to move between controls, and Escape to close a dialog.",
            },
            {
              q: "Can I export or delete my account?",
              a: "Yes. Open the account page. Export downloads your data as a JSON file. Delete removes the account after your password.",
            },
          ].map((item) => (
            <details key={item.q} className="group rounded-xl border border-line-soft bg-abyss p-4">
              <summary className="title-3 cursor-pointer list-none text-ink marker:content-none">
                <span className="mr-2 inline-block text-cyan transition-transform duration-200 group-open:rotate-90">›</span>
                {item.q}
              </summary>
              <p className="body-6 mt-2 text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </section>

      <Panel className="mt-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="title-1">Run the project</h2>
          <CopyButton text={`bun install\nbun run dev:bun\n# open http://127.0.0.1:3000\n\n# checks\nbun run typecheck\nbun run build:bun\nbun run verify:quests`} label="Copy commands" />
        </div>
        <pre className="mt-2 overflow-x-auto rounded-lg border border-line bg-abyss p-3 font-mono text-xs text-[#c8d6ec]">{`bun install
bun run dev:bun
# open http://127.0.0.1:3000

# checks
bun run typecheck
bun run build:bun
bun run verify:quests`}</pre>
        <p className="caption-2 mt-2 text-muted">Node is not installed on this machine, so Bun runs the toolchain. With Node installed, use npm run dev.</p>
        <div className="mt-4 flex gap-3 text-sm">
          <Link href="/quests" className="text-cyan underline underline-offset-4">Quest log</Link>
          <Link href="/dashboard" className="text-cyan underline underline-offset-4">Dashboard</Link>
        </div>
      </Panel>
    </AppShell>
  );
}
