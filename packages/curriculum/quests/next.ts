import type { Progress, Quest } from "@/packages/shared/types";
import { QUESTS } from "@/packages/curriculum/quests/index";

/** Next unlocked quest for a path. Kept separate from the progress provider so
 * pages that do not need full quest content do not pull the quest dataset. */
export function nextQuest(p: Progress, path: "dsa" | "fullstack"): Quest | undefined {
  const list = QUESTS.filter((q) => q.path === path).sort((a, b) => a.world - b.world || a.index - b.index);
  const unlocked = (quest: Quest) => {
    if (quest.index === 1) return true;
    const prev = QUESTS.find((q) => q.path === quest.path && q.world === quest.world && q.index === quest.index - 1);
    return Boolean(prev && p.wins[prev.id]);
  };
  return list.find((q) => !p.wins[q.id] && unlocked(q)) ?? list.find((q) => !p.wins[q.id]) ?? list[0];
}
