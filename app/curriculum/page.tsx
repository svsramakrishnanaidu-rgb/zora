import Link from "next/link";
import { AppShell } from "@/frontend/components/AppShell";
import { Breadcrumbs } from "@/frontend/components/Breadcrumbs";
import { Badge, Panel } from "@/frontend/components/ui";
import { curriculumCoverage } from "@/packages/curriculum/index";
import { LESSONS } from "@/packages/curriculum/lessons/index";

export const metadata = { title: "Curriculum coverage · zora" };

export default function CurriculumPage() {
  const coverage = curriculumCoverage(LESSONS);

  return (
    <AppShell wide>
      <Breadcrumbs items={[{ label: "Curriculum" }]} />
      <h1 className="heading-4">Curriculum coverage</h1>
      <p className="body-6 mt-1 max-w-[720px] text-muted">
        These numbers come straight from the curriculum data. Nothing here is estimated. A level counts as covered only when a
        written lesson or a playable quest exists.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Levels", value: coverage.levels },
          { label: "Published lessons", value: coverage.lessons },
          { label: "Quests mapped", value: coverage.quests },
          { label: "Levels with no content", value: coverage.levelsWithoutContent },
        ].map((item) => (
          <Panel key={item.label} className="p-4">
            <p className="caption-5 text-dim">{item.label}</p>
            <p className="heading-5 mt-1">{item.value}</p>
          </Panel>
        ))}
      </div>

      <Panel className="mt-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="title-1">Validation</h2>
          {coverage.issues.length === 0 ? (
            <Badge tone="mint">No issues</Badge>
          ) : (
            <Badge tone="neutral">{coverage.issues.length} issue(s)</Badge>
          )}
        </div>
        {coverage.issues.length === 0 ? (
          <p className="body-6 mt-1 text-muted">
            Every prerequisite points at an earlier level. There are no cycles, no duplicate titles and no duplicate lessons.
            Re-running the import keeps one lesson per level.
          </p>
        ) : (
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {coverage.issues.map((issue) => (
              <li key={issue.message}>{issue.message}</li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <caption className="sr-only">Levels, lessons and quests per band</caption>
          <thead>
            <tr className="border-b border-line text-dim">
              <th scope="col" className="py-2 pr-3 font-medium">Band</th>
              <th scope="col" className="py-2 pr-3 font-medium">Levels</th>
              <th scope="col" className="py-2 pr-3 font-medium">Lessons</th>
              <th scope="col" className="py-2 pr-3 font-medium">Levels with a quest</th>
              <th scope="col" className="py-2 font-medium">Quests</th>
            </tr>
          </thead>
          <tbody>
            {coverage.rows.map((row) => (
              <tr key={row.band.id} className="border-b border-line-soft">
                <th scope="row" className="py-2 pr-3 font-medium text-ink">{row.band.name}</th>
                <td className="py-2 pr-3 text-muted">{row.band.from}-{row.band.to}</td>
                <td className="py-2 pr-3 text-muted">{row.withLesson}/{row.levels}</td>
                <td className="py-2 pr-3 text-muted">{row.withQuest}</td>
                <td className="py-2 text-muted">{row.quests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Panel className="mt-4 p-4">
        <h2 className="title-1">Published content items</h2>
        <ul className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          {Object.entries(coverage.content).map(([key, value]) => (
            <li key={key} className="flex items-center justify-between gap-2 rounded-lg border border-line-soft bg-abyss px-2.5 py-1.5">
              <span className="text-muted capitalize">{key.replace(/([A-Z])/g, " $1").toLowerCase()}</span>
              <span className="text-ink">{value}</span>
            </li>
          ))}
        </ul>
        <p className="caption-2 mt-3 text-muted">
          The targets in the brief (2,000+ problems, 2,000+ MCQs and so on) are not reached yet. The gap is listed level by level
          in <Link href="/roadmap" className="text-cyan underline underline-offset-4">the roadmap</Link>.
        </p>
      </Panel>
    </AppShell>
  );
}
