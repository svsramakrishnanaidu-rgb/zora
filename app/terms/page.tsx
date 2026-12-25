import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Panel } from "@/frontend/components/ui";

export const metadata = { title: "Terms and conditions", description: "The rules for using zora, and what the certificates do and do not mean." };

const SECTIONS = [
  {
    title: "The service",
    body: "zora is a practice environment for programming. Lessons, quests, reviews, company simulations, interviews and multiplayer matches are training material. They are not accredited education and not professional advice.",
  },
  {
    title: "Accounts",
    body: "Keep your password private. You are responsible for actions under your session. Do not attempt to break other learners' accounts, rooms or content. Automated abuse and scraping are not allowed.",
  },
  {
    title: "Simulated experience",
    body: "The virtual company, roles, sprints, deployments and reviews are a simulation. They must not be presented as paid employment or as work history. Certificates are practice records from this app, not accredited qualifications.",
  },
  {
    title: "Community rules",
    body: "Ask clear questions, answer without dumping a complete solution to a graded task, and do not post secrets, abuse or spam. Reports go to a moderation queue. Accounts may be limited for repeated abuse.",
  },
  {
    title: "Your content",
    body: "You keep ownership of code, notes and posts you write. You grant this app permission to store and display them as needed for the feature you use. Published profiles and certificates are visible to anyone with the link until you unpublish them.",
  },
  {
    title: "AI output",
    body: "Professor Zora can be wrong. It is told not to give full answers to graded work, and replies to graded hints are filtered, but you must check every statement. Passing a check is the only proof that your code works.",
  },
  {
    title: "Availability and liability",
    body: "The app is provided as-is, without a warranty. Data can be lost if the database fails and no backup exists. Deployers must set up backups and monitoring. Do not rely on this app for anything safety-critical.",
  },
  {
    title: "Changes",
    body: "Features and these terms can change. Continuing to use the app after a change means you accept the new terms. If you do not agree, export what you need and delete your account.",
  },
];

export default function TermsPage() {
  return (
    <AppShell>
      <p className="caption-4 tracking-[0.14em] text-cyan uppercase">Legal</p>
      <h1 className="heading-4 mt-1">Terms and conditions</h1>
      <p className="caption-2 mt-1 text-muted">Last updated 13 December 2026. Replace the operator details before a real launch.</p>
      <div className="mt-3 space-y-2">
        {SECTIONS.map((section) => (
          <Panel key={section.title} className="p-4">
            <h2 className="title-4">{section.title}</h2>
            <p className="caption-2 mt-1 text-muted">{section.body}</p>
          </Panel>
        ))}
      </div>
      <p className="caption-5 mt-3 text-dim">
        See also <Link href="/privacy" className="text-cyan hover:underline">Privacy</Link>.
      </p>
    </AppShell>
  );
}
