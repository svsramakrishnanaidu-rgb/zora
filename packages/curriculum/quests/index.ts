import { DSA_QUESTS } from "@/packages/curriculum/quests/dsa";
import { DSA_QUESTS_2 } from "@/packages/curriculum/quests/dsa2";
import { FULLSTACK_QUESTS } from "@/packages/curriculum/quests/fullstack";
import { FULLSTACK_QUESTS_2 } from "@/packages/curriculum/quests/fullstack2";
import type { Path, Quest } from "@/packages/shared/types";
import { WORLDS } from "@/packages/shared/worlds";

export const QUESTS: Quest[] = [...DSA_QUESTS, ...DSA_QUESTS_2, ...FULLSTACK_QUESTS, ...FULLSTACK_QUESTS_2];

const byId = new Map(QUESTS.map((q) => [q.id, q]));
const byCode = new Map(QUESTS.map((q) => [q.code, q]));

export function questById(id: string): Quest | undefined {
  return byId.get(id);
}

export function questByCode(code: string): Quest | undefined {
  return byCode.get(code);
}

export function questsForPath(path: Path): Quest[] {
  return QUESTS.filter((q) => q.path === path).sort((a, b) => a.world - b.world || a.index - b.index);
}

export function worldQuests(path: Path, world: number): Quest[] {
  return questsForPath(path).filter((q) => q.world === world);
}

/** Quests released in this build. */
export function releasedQuests(path: Path): Quest[] {
  return questsForPath(path);
}

/** Worlds that still need their lessons written. */
export function pendingWorlds(path: Path): number[] {
  return WORLDS.filter((w) => w.path === path && w.quests.every((code) => !byCode.has(code))).map((w) => w.id);
}
