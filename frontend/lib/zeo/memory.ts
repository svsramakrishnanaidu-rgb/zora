"use client";

/**
 * User-controlled Professor Zora memory. Only a small, relevant slice is sent to a
 * provider, never the whole record. Every entry can be edited or deleted.
 */

const KEY = "zora.zeo.memory.v1";
const MAX_ITEMS = 40;
const MAX_PROMPT_ITEMS = 8;

export type MemoryKind =
  | "goal"
  | "language"
  | "level"
  | "mastered"
  | "mistake"
  | "style"
  | "weak"
  | "revision"
  | "other";

export type MemoryItem = {
  id: string;
  kind: MemoryKind;
  text: string;
  at: string;
  expiresAt?: string;
};

export type MemoryState = {
  enabled: boolean;
  privateMode: boolean;
  items: MemoryItem[];
};

const EMPTY: MemoryState = { enabled: true, privateMode: false, items: [] };

export const MEMORY_KINDS: { id: MemoryKind; label: string; hint: string }[] = [
  { id: "goal", label: "Learning goal", hint: "For example: become job ready in backend development." },
  { id: "language", label: "Preferred language", hint: "English, Telugu, or mixed Telugu-English." },
  { id: "level", label: "Current level", hint: "For example: comfortable with arrays, new to graphs." },
  { id: "mastered", label: "Mastered topics", hint: "Topics the learner can already explain and use." },
  { id: "mistake", label: "Recurring mistake", hint: "For example: forgets the base case in recursion." },
  { id: "style", label: "Teaching style", hint: "For example: short steps, everyday examples first." },
  { id: "weak", label: "Weak subject", hint: "Topics that need more practice." },
  { id: "revision", label: "Revision need", hint: "What the learner wants to revise soon." },
  { id: "other", label: "Other", hint: "Any other preference Professor Zora should respect." },
];

function read(): MemoryState {
  if (typeof window === "undefined") return EMPTY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as Partial<MemoryState>;
    return {
      enabled: parsed.enabled !== false,
      privateMode: Boolean(parsed.privateMode),
      items: Array.isArray(parsed.items)
        ? parsed.items.filter((item) => item && typeof item.text === "string" && item.text.trim().length > 0)
        : [],
    };
  } catch {
    return EMPTY;
  }
}

function write(state: MemoryState): MemoryState {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full: the session keeps the value in memory only */
    }
  }
  return state;
}

function uid(): string {
  return `mem${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Expired entries are dropped on read, so an old preference cannot linger. */
export function memoryState(): MemoryState {
  const state = read();
  const now = Date.now();
  const live = state.items.filter((item) => !item.expiresAt || new Date(item.expiresAt).getTime() > now);
  if (live.length !== state.items.length) write({ ...state, items: live });
  return { ...state, items: live };
}

export function addMemory(kind: MemoryKind, text: string, months = 6): MemoryState {
  const state = memoryState();
  const clean = text.trim().replace(/\s+/g, " ").slice(0, 240);
  if (!clean) return state;
  // Duplicate prevention: same kind and near-identical text is one entry.
  const duplicate = state.items.find((item) => item.kind === kind && item.text.toLowerCase() === clean.toLowerCase());
  if (duplicate) return state;
  const item: MemoryItem = {
    id: uid(),
    kind,
    text: clean,
    at: new Date().toISOString(),
    expiresAt: months > 0 ? new Date(Date.now() + months * 30 * 86400000).toISOString() : undefined,
  };
  const items = [...state.items, item].slice(-MAX_ITEMS);
  // An outdated correction replaces an older entry of the same kind when the
  // learner edits one explicitly, but new facts are kept side by side.
  return write({ ...state, items });
}

export function updateMemory(id: string, text: string): MemoryState {
  const state = memoryState();
  const items = state.items.map((item) =>
    item.id === id ? { ...item, text: text.trim().slice(0, 240), at: new Date().toISOString() } : item,
  );
  return write({ ...state, items: items.filter((item) => item.text) });
}

export function deleteMemory(id: string): MemoryState {
  const state = memoryState();
  return write({ ...state, items: state.items.filter((item) => item.id !== id) });
}

export function clearMemory(): MemoryState {
  return write({ ...memoryState(), items: [] });
}

export function setMemoryEnabled(enabled: boolean): MemoryState {
  return write({ ...memoryState(), enabled });
}

export function setPrivateMode(privateMode: boolean): MemoryState {
  return write({ ...memoryState(), privateMode });
}

/**
 * Selects the memories that matter for this question: same kind first, then
 * keyword overlap with the question. Capped in count and length.
 */
export function memoryForPrompt(question = "", limit = MAX_PROMPT_ITEMS): string[] {
  const state = memoryState();
  if (!state.enabled || state.privateMode) return [];
  const words = question
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .filter((word) => word.length > 3);
  const scored = state.items.map((item) => {
    const text = item.text.toLowerCase();
    const overlap = words.filter((word) => text.includes(word)).length;
    const weight = ["goal", "language", "level", "style"].includes(item.kind) ? 2 : 1;
    return { item, score: overlap * 3 + weight };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item }) => `${item.kind}: ${item.text.slice(0, 160)}`);
}

/** Detects facts worth remembering from a learner's own message. */
export function suggestMemory(text: string): { kind: MemoryKind; text: string } | null {
  const clean = text.trim();
  if (clean.length < 8 || clean.length > 240) return null;
  const lower = clean.toLowerCase();
  if (/\b(i am|i'm|im)\b.*\b(beginner|new to|learning|student)\b/.test(lower)) return { kind: "level", text: clean };
  if (/\b(my goal|i want to|i need to|aiming)\b/.test(lower)) return { kind: "goal", text: clean };
  if (/\b(i keep|i always|i often)\b.*\b(forget|mistake|confus|wrong)\b/.test(lower)) return { kind: "mistake", text: clean };
  if (/\b(explain|teach)\b.*\b(simple|slow|example|telugu)\b/.test(lower)) return { kind: "style", text: clean };
  if (/\b(weak|struggling|hard for me|difficult for me)\b/.test(lower)) return { kind: "weak", text: clean };
  return null;
}
