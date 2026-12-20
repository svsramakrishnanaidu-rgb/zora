export type Snapshot = { at: string; code: string; note: string };

const HISTORY_LIMIT = 20;

export function loadHistory(key: string): Snapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(`zora.studio.history.${key}`);
    const parsed = raw ? (JSON.parse(raw) as Snapshot[]) : [];
    return Array.isArray(parsed) ? parsed.slice(0, HISTORY_LIMIT) : [];
  } catch {
    return [];
  }
}

export function pushHistory(key: string, code: string, note: string): Snapshot[] {
  const next = [{ at: new Date().toISOString(), code, note }, ...loadHistory(key)].slice(0, HISTORY_LIMIT);
  try {
    window.localStorage.setItem(`zora.studio.history.${key}`, JSON.stringify(next));
  } catch {
    /* storage full: keep the in-memory copy */
  }
  return next;
}

export function clearHistory(key: string): void {
  try {
    window.localStorage.removeItem(`zora.studio.history.${key}`);
  } catch {
    /* nothing to clear */
  }
}

/** Line diff by longest common subsequence. Enough to compare two drafts. */
export type DiffRow = { kind: "same" | "add" | "remove"; text: string; left: number | null; right: number | null };

export function lineDiff(before: string, after: string): DiffRow[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      rows.push({ kind: "same", text: a[i], left: i + 1, right: j + 1 });
      i += 1;
      j += 1;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      rows.push({ kind: "remove", text: a[i], left: i + 1, right: null });
      i += 1;
    } else {
      rows.push({ kind: "add", text: b[j], left: null, right: j + 1 });
      j += 1;
    }
  }
  while (i < a.length) {
    rows.push({ kind: "remove", text: a[i], left: i + 1, right: null });
    i += 1;
  }
  while (j < b.length) {
    rows.push({ kind: "add", text: b[j], left: null, right: j + 1 });
    j += 1;
  }
  return rows;
}
