"use client";

import { useMemo, useState } from "react";
import { Fire } from "@phosphor-icons/react";
import { useProgress } from "@/frontend/components/ProgressProvider";

const DAY_LABELS = ["M", "T", "W", "T", "F", "S", "S"];
const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function startOfWeek(date: Date): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - day);
  return copy;
}

export function WeeklyActivityChart() {
  const { progress } = useProgress();
  const [active, setActive] = useState<number | null>(null);

  const { counts, streak, total, max } = useMemo(() => {
    const v2 = progress.v2;
    const perDay = new Map<string, number>();
    const add = (iso: string | undefined) => {
      if (!iso) return;
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return;
      const key = localDayKey(date);
      perDay.set(key, (perDay.get(key) ?? 0) + 1);
    };
    for (const item of Object.values(v2.completions)) add(item.at);
    for (const item of Object.values(progress.wins ?? {})) add(item.at);
    const weekStart = startOfWeek(new Date());
    const week = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(weekStart);
      date.setDate(weekStart.getDate() + index);
      return perDay.get(localDayKey(date)) ?? 0;
    });
    // Current streak counted from today (or yesterday) backwards using real completions.
    let cursor = new Date();
    if (!perDay.has(localDayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
    let run = 0;
    while (perDay.has(localDayKey(cursor))) {
      run += 1;
      cursor.setDate(cursor.getDate() - 1);
      if (run > 3650) break;
    }
    const top = Math.max(...week, 0);
    const scale = Math.max(4, Math.ceil(top / 4) * 4);
    return { counts: week, streak: run, total: week.reduce((sum, n) => sum + n, 0), max: scale };
  }, [progress]);

  const hasActivity = total > 0;
  return (
    <section className="hunter-card p-5 sm:p-6" aria-labelledby="weekly-activity-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="weekly-activity-title" className="text-[24px] leading-tight font-extrabold text-ink">
          Weekly activity
        </h2>
        {streak > 0 ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#FF914D]">
            <Fire size={18} weight="fill" aria-hidden="true" /> {streak} day streak
          </span>
        ) : null}
      </div>

      {!hasActivity ? (
        <div className="mt-8 flex min-h-[170px] flex-col items-center justify-center rounded-xl border border-dashed border-[#2D314A] px-4 text-center">
          <p className="text-sm font-bold text-ink">No activity yet this week</p>
          <p className="mt-1 text-xs leading-5 text-[#8B90AA]">Complete a Learn task to start your real activity chart.</p>
        </div>
      ) : (
        <div className="mt-5">
          <div className="flex gap-2">
            <div className="flex h-[168px] w-7 shrink-0 flex-col justify-between pb-6 text-right text-[11px] font-medium text-[#8B90AA]">
              {[1, 0.75, 0.5, 0.25, 0].map((ratio) => (
                <span key={ratio}>{Math.round(max * ratio)}</span>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div className="relative h-[140px]">
                {[0, 1, 2, 3].map((line) => (
                  <div
                    key={line}
                    className="absolute inset-x-0 border-t border-[#2D314A]"
                    style={{ top: `${line * 33.33}%` }}
                    aria-hidden="true"
                  />
                ))}
                <div className="relative flex h-full items-end justify-between gap-1.5 px-1">
                  {counts.map((count, index) => {
                    const height = count > 0 ? Math.max(10, (count / max) * 100) : 0;
                    const selected = active === index;
                    return (
                      <button
                        key={index}
                        type="button"
                        onMouseEnter={() => setActive(index)}
                        onMouseLeave={() => setActive((value) => (value === index ? null : value))}
                        onFocus={() => setActive(index)}
                        onBlur={() => setActive((value) => (value === index ? null : value))}
                        onClick={() => setActive((value) => (value === index ? null : index))}
                        className="group relative flex h-full flex-1 flex-col items-center justify-end rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#45E8F2]"
                        aria-label={`${DAY_NAMES[index]}: ${count} completed ${count === 1 ? "exercise" : "exercises"}`}
                        aria-pressed={selected}
                      >
                        {selected ? (
                          <span className="pointer-events-none absolute bottom-[calc(var(--bar-h)+8px)] z-10 whitespace-nowrap rounded-lg border border-[#454961] bg-[#0D101E] px-2 py-1 text-[11px] font-bold text-ink shadow-xl" style={{ "--bar-h": `${height}%` } as React.CSSProperties}>
                            {DAY_NAMES[index]}: {count}
                          </span>
                        ) : null}
                        <span
                          className="w-full max-w-[30px] rounded-t-[8px] bg-gradient-to-t from-[#8460D8] via-[#A67BFA] to-[#D3B4FF] transition-all duration-200 group-hover:brightness-110"
                          style={{ height: `${height}%`, minHeight: count > 0 ? 10 : 0 }}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex justify-between gap-1.5 px-1">
                {DAY_LABELS.map((label, index) => (
                  <span key={index} className="flex-1 pt-2 text-center text-[11px] font-semibold text-[#B9BDD4]" aria-hidden="true">
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
