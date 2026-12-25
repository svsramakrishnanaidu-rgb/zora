import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Panel } from "@/frontend/components/ui";

export const metadata = { title: "Privacy policy", description: "What zora stores, where it is stored, and how to delete it." };

const SECTIONS = [
  {
    title: "What is stored on your device",
    body: "Your quest progress, drafts, notes, flashcards, mistakes, review dates, character choices and arena records are stored in this browser's local storage. They stay after you close the tab, and they are removed when you clear site data.",
  },
  {
    title: "What the server stores when you sign in",
    body: "Email, name, a password hash, a session row, one profile row, server XP events, claimed quest rewards, interviews, certificates you issue, guild and forum content, rooms you create and notification settings. Passwords are hashed with a slow one-way function; the original is never stored.",
  },
  {
    title: "Cookies",
    body: "One cookie, zora_session, keeps you signed in. It is HTTP-only, SameSite=Lax, and secure in production. There are no advertising, tracking or analytics cookies. The cookie banner records your choice in local storage only.",
  },
  {
    title: "AI requests",
    body: "When you use Professor Zora, the text you send (and any image you attach) goes to a configured provider such as Groq, Gemini, Google, Z.AI, NVIDIA or OpenRouter. Provider keys live on the server, never in the browser. Do not send secrets or personal data in prompts.",
  },
  {
    title: "Public content",
    body: "Forum posts are public to signed-in learners. A developer profile and certificate are public only after you turn publishing on; you can turn it off at any time. Certificates show your name, title, rule and evidence counts.",
  },
  {
    title: "Your control",
    body: "You can delete learning history on the Analytics or Twin page, unpublish your profile in the career centre, and delete your account and its rows from the Account page. Deleting an account also removes certificates and forum content.",
  },
  {
    title: "Children",
    body: "The app is a learning tool. If you are under the age required in your country to consent to data processing, use it with a parent or guardian.",
  },
];

export default function PrivacyPage() {
  return (
    <AppShell>
      <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Legal</p>
      <h1 className="heading-4 mt-1">Privacy policy</h1>
      <p className="caption-2 mt-1 text-muted">Last updated 13 December 2026. This describes the code in this repository. If you deploy it, you are the data controller and must complete this page with your details.</p>
      <div className="mt-3 space-y-2">
        {SECTIONS.map((section) => (
          <Panel key={section.title} className="p-4">
            <h2 className="title-4">{section.title}</h2>
            <p className="caption-2 mt-1 text-muted">{section.body}</p>
          </Panel>
        ))}
      </div>
      <p className="caption-5 mt-3 text-dim">
        See also <Link href="/terms" className="text-cyan hover:underline">Terms</Link> and <Link href="/help" className="text-cyan hover:underline">Help</Link>.
      </p>
    </AppShell>
  );
}
