"use client";

import { useSyncExternalStore } from "react";
import { looksTruncated, type ResponseMode } from "@/services/ai/budget";
import { memoryForPrompt } from "@/frontend/lib/zeo/memory";

const KEY = "zora.zeo.v1";
const DRAFT_KEY = "zora.zeo.drafts.v1";
const NOTES_KEY = "zora.zeo.notes.v1";
const BOOKMARK_KEY = "zora.zeo.bookmarks.v1";
const MAX_CONVERSATIONS = 60;
const MAX_MESSAGES = 200;

export type ZeoRole = "user" | "assistant";

export type ZeoMessage = {
  id: string;
  role: ZeoRole;
  content: string;
  at: string;
  provider?: string;
  cached?: boolean;
  guarded?: boolean;
  stopped?: boolean;
  truncated?: boolean;
  error?: string;
  mode?: ResponseMode;
};

export type ZeoConversation = {
  id: string;
  title: string;
  at: string;
  messages: ZeoMessage[];
  /** The page or tool this thread belongs to, for example "quest:two-sum". */
  workspace?: string;
  folder?: string;
  pinned?: boolean;
  archived?: boolean;
  updatedAt?: string;
  /** Server copy id, used for multi-device sync. */
  remoteId?: string;
};

export type ZeoSnapshot = {
  ready: boolean;
  conversations: ZeoConversation[];
  activeId: string | null;
  language: string;
  localOnly: boolean;
  mode: ResponseMode;
  streamingId: string | null;
  streamingConversationId: string | null;
  syncedAt: string | null;
};

export type ZeoContext = {
  page?: string;
  questCode?: string;
  questTitle?: string;
  goal?: string;
  concept?: string;
  hint?: string;
  code?: string;
  lastCheck?: string;
  level?: number;
  weak?: string;
  lang?: "en" | "te" | "hi";
};

export type ZeoSendOptions = {
  regenerate?: boolean;
  image?: string | null;
  task?: "chat" | "hint" | "code" | "error" | "complexity" | "research" | "vision" | "summary" | "teach";
  hintLevel?: number;
  appendUser?: boolean;
  mode?: ResponseMode;
};

type Stored = {
  conversations?: ZeoConversation[];
  activeId?: string | null;
  language?: string;
  localOnly?: boolean;
  mode?: ResponseMode;
  syncedAt?: string | null;
};

const emptyState: ZeoSnapshot = {
  ready: false,
  conversations: [],
  activeId: null,
  language: "en",
  localOnly: false,
  mode: "normal",
  streamingId: null,
  streamingConversationId: null,
  syncedAt: null,
};

let state: ZeoSnapshot = emptyState;
const listeners = new Set<() => void>();
let hydrated = false;
let controller: AbortController | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let pending = "";
let fullText = "";
let liveConversationId: string | null = null;
let liveMessageId: string | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let finishReason: string | null = null;
let lastPiece = "";

function emit() {
  for (const listener of listeners) listener();
}

function uid(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function makeConversation(workspace?: string, title = "New conversation"): ZeoConversation {
  return {
    id: uid("c"),
    title,
    at: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    messages: [],
    workspace,
  };
}

function readStore(): Stored {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Stored) : {};
  } catch {
    return {};
  }
}

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  const stored = readStore();
  const conversations = Array.isArray(stored.conversations)
    ? stored.conversations.filter((item) => item && typeof item.id === "string" && Array.isArray(item.messages))
    : [];
  const mode: ResponseMode = stored.mode === "quick" || stored.mode === "detailed" || stored.mode === "deep" ? stored.mode : "normal";
  if (conversations.length === 0) {
    const fresh = makeConversation();
    state = { ...state, ready: true, conversations: [fresh], activeId: fresh.id, language: stored.language ?? "en", localOnly: Boolean(stored.localOnly), mode, syncedAt: stored.syncedAt ?? null };
  } else {
    const activeId = stored.activeId && conversations.some((item) => item.id === stored.activeId) ? stored.activeId : conversations[0].id;
    state = { ...state, ready: true, conversations, activeId, language: stored.language ?? "en", localOnly: Boolean(stored.localOnly), mode, syncedAt: stored.syncedAt ?? null };
  }
  emit();
  persist();
}

function persistNow() {
  if (typeof window === "undefined") return;
  try {
    const trimmed = state.conversations.slice(0, MAX_CONVERSATIONS).map((conversation) => ({
      ...conversation,
      messages: conversation.messages.slice(-MAX_MESSAGES),
    }));
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        conversations: trimmed,
        activeId: state.activeId,
        language: state.language,
        localOnly: state.localOnly,
        mode: state.mode,
        syncedAt: state.syncedAt,
      }),
    );
  } catch {
    /* the chat still works when storage is full or blocked */
  }
}

function persist() {
  if (typeof window === "undefined") return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistNow();
  }, 400);
}

function setState(patch: Partial<ZeoSnapshot>) {
  state = { ...state, ...patch };
  emit();
}

function activeConversation(): ZeoConversation | null {
  return state.conversations.find((item) => item.id === state.activeId) ?? null;
}

function patchConversation(id: string, updater: (conversation: ZeoConversation) => ZeoConversation) {
  state = {
    ...state,
    conversations: state.conversations.map((item) =>
      item.id === id ? { ...updater(item), updatedAt: new Date().toISOString() } : item,
    ),
  };
  emit();
}

function patchMessage(conversationId: string, messageId: string, patch: Partial<ZeoMessage>) {
  patchConversation(conversationId, (conversation) => ({
    ...conversation,
    messages: conversation.messages.map((message) => (message.id === messageId ? { ...message, ...patch } : message)),
  }));
}

function ensureActive(): string {
  const current = activeConversation();
  if (current) return current.id;
  const fresh = makeConversation();
  setState({ conversations: [fresh, ...state.conversations], activeId: fresh.id });
  return fresh.id;
}

/* ---------------------------------------------------------------- */
/* Public actions                                                    */
/* ---------------------------------------------------------------- */

export function zeoNewConversation(workspace?: string): void {
  hydrate();
  const fresh = makeConversation(workspace);
  setState({ conversations: [fresh, ...state.conversations].slice(0, MAX_CONVERSATIONS), activeId: fresh.id });
  persist();
}

/**
 * Opens the thread for a workspace. A graded quest keeps its own thread, so a
 * learner can return to a challenge and continue the conversation there.
 * General questions never inherit quest code: the context is sent by the page
 * that mounts the workspace, not by this store.
 */
export function zeoOpenWorkspace(workspace: string, options: { title?: string; reuse?: boolean } = {}): string {
  hydrate();
  const existing = state.conversations.find((item) => item.workspace === workspace && !item.archived);
  if (existing && options.reuse !== false) {
    setState({ activeId: existing.id });
    persist();
    return existing.id;
  }
  const fresh = makeConversation(workspace, options.title ?? "New conversation");
  setState({ conversations: [fresh, ...state.conversations].slice(0, MAX_CONVERSATIONS), activeId: fresh.id });
  persist();
  return fresh.id;
}

export function zeoSetWorkspace(id: string, workspace: string | undefined): void {
  patchConversation(id, (conversation) => ({ ...conversation, workspace }));
  persist();
}

export function zeoSelectConversation(id: string): void {
  if (!state.conversations.some((item) => item.id === id)) return;
  setState({ activeId: id });
  persist();
}

export function zeoDeleteConversation(id: string): void {
  const rest = state.conversations.filter((item) => item.id !== id);
  const conversations = rest.length > 0 ? rest : [makeConversation()];
  const activeId = state.activeId === id ? conversations[0].id : state.activeId;
  setState({ conversations, activeId });
  persist();
}

export function zeoRenameConversation(id: string, title: string): void {
  patchConversation(id, (conversation) => ({ ...conversation, title: title.slice(0, 80) || "Conversation" }));
  persist();
}

export function zeoPinConversation(id: string, pinned = true): void {
  patchConversation(id, (conversation) => ({ ...conversation, pinned }));
  persist();
}

export function zeoArchiveConversation(id: string, archived = true): void {
  patchConversation(id, (conversation) => ({ ...conversation, archived }));
  persist();
}

export function zeoSetFolder(id: string, folder: string): void {
  patchConversation(id, (conversation) => ({ ...conversation, folder: folder.trim().slice(0, 40) || undefined }));
  persist();
}

export function zeoFolders(): string[] {
  return [...new Set(state.conversations.map((item) => item.folder).filter((item): item is string => Boolean(item)))].sort();
}

export function zeoExportConversation(id: string): string {
  const conversation = state.conversations.find((item) => item.id === id);
  if (!conversation) return "";
  const lines = [`# ${conversation.title}`, `Exported ${new Date().toISOString()}`, ""];
  for (const message of conversation.messages) {
    lines.push(`## ${message.role === "user" ? "Learner" : "Professor Zora"} · ${new Date(message.at).toLocaleString()}`, "", message.content, "");
  }
  return lines.join("\n");
}

export function zeoSetLanguage(language: string): void {
  hydrate();
  setState({ language });
  persist();
}

export function zeoSetLocalOnly(localOnly: boolean): void {
  hydrate();
  setState({ localOnly });
  persist();
}

export function zeoSetMode(mode: ResponseMode): void {
  hydrate();
  setState({ mode });
  persist();
}

export function zeoStop(): void {
  controller?.abort();
  controller = null;
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (liveConversationId && liveMessageId) {
    patchMessage(liveConversationId, liveMessageId, { content: tidy(fullText), stopped: true });
  }
  fullText = "";
  pending = "";
  liveConversationId = null;
  liveMessageId = null;
  setState({ streamingId: null, streamingConversationId: null });
  persistNow();
}

export function zeoBusy(): boolean {
  return state.streamingId !== null;
}

/** Removes a paragraph that the model sent twice and a chunk that arrived twice. */
function tidy(text: string): string {
  const paragraphs = text.split(/\n{2,}/);
  const kept: string[] = [];
  for (const paragraph of paragraphs) {
    const clean = paragraph.trim();
    if (!clean) continue;
    const previous = kept[kept.length - 1];
    if (previous && previous === clean) continue;
    kept.push(clean);
  }
  return kept.join("\n\n");
}

export async function zeoSend(question: string, context: ZeoContext = {}, options: ZeoSendOptions = {}): Promise<void> {
  hydrate();
  if (state.streamingId) return;
  const text = question.trim();
  if (!text && !options.image) return;

  const conversationId = ensureActive();
  const conversation = state.conversations.find((item) => item.id === conversationId);
  if (!conversation) return;

  const appendUser = options.appendUser !== false;
  const mode = options.mode ?? state.mode;
  const userMessage: ZeoMessage = { id: uid("m"), role: "user", content: text, at: new Date().toISOString() };
  const reply: ZeoMessage = { id: uid("m"), role: "assistant", content: "", at: new Date().toISOString(), mode };

  const history = conversation.messages
    .filter((message) => message.content && !message.error)
    .slice(-8)
    .map((message) => ({ role: message.role, content: message.content }));

  patchConversation(conversationId, (item) => ({
    ...item,
    title: item.messages.length === 0 ? (text || "Image question").slice(0, 60) : item.title,
    messages: appendUser ? [...item.messages, userMessage, reply] : [...item.messages, reply],
  }));

  fullText = "";
  pending = "";
  lastPiece = "";
  finishReason = null;
  liveConversationId = conversationId;
  liveMessageId = reply.id;
  setState({ streamingId: reply.id, streamingConversationId: conversationId });

  const abort = new AbortController();
  controller = abort;
  const memory = memoryForPrompt(text);

  try {
    const response = await fetch("/api/mentor", {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: abort.signal,
      body: JSON.stringify({
        question: text,
        history,
        context,
        task: options.task ?? "chat",
        hintLevel: options.hintLevel ?? 0,
        language: state.language,
        localOnly: state.localOnly,
        regenerate: options.regenerate,
        image: options.image ?? undefined,
        mode,
        memory,
        workspace: conversation.workspace ?? null,
      }),
    });

    if (!response.ok || !response.body) {
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      const message =
        data.message ??
        (response.status === 429
          ? "Too many questions in one minute. Wait a moment and ask again."
          : "Professor Zora is not connected. The built-in guide in the lessons still works.");
      patchMessage(conversationId, reply.id, { content: message, error: data.error ?? "offline" });
      setState({ streamingId: null, streamingConversationId: null });
      liveConversationId = null;
      liveMessageId = null;
      return;
    }

    const provider = response.headers.get("x-zeo-provider") ?? "zeo";
    const guarded = response.headers.get("x-zeo-guarded") === "1";
    const cached = response.headers.get("x-zeo-cached") === "1";
    const reader = response.body.getReader();
    const decoder = new TextDecoder();

    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      pending += chunk;
      let newline = pending.indexOf("\n");
      while (newline >= 0) {
        const line = pending.slice(0, newline).trim();
        pending = pending.slice(newline + 1);
        if (line.startsWith("data:")) {
          const payload = line.slice(5).trim();
          if (payload && payload !== "[DONE]") {
            try {
              const parsed = JSON.parse(payload) as {
                choices?: { delta?: { content?: string }; message?: { content?: string }; finish_reason?: string }[];
              };
              const choice = parsed.choices?.[0];
              if (choice?.finish_reason) finishReason = choice.finish_reason;
              const piece = choice?.delta?.content ?? choice?.message?.content ?? "";
              if (piece) {
                // A provider sometimes repeats the same delta; do not double it.
                if (piece === lastPiece && fullText.endsWith(piece)) {
                  lastPiece = piece;
                } else {
                  fullText += piece;
                  lastPiece = piece;
                }
                scheduleFlush(provider, guarded, cached);
              }
            } catch {
              /* a frame cut across chunks waits for the next read */
            }
          }
        }
        newline = pending.indexOf("\n");
      }
    }

    flushNow(provider, guarded, cached);
    if (!fullText.trim()) {
      patchMessage(conversationId, reply.id, {
        content: "Professor Zora returned an empty reply. Ask again, or try a shorter question.",
        error: "empty",
        provider,
      });
    } else {
      const cut = looksTruncated(fullText, finishReason);
      patchMessage(conversationId, reply.id, {
        content: tidy(fullText),
        provider,
        guarded: guarded || undefined,
        cached: cached || undefined,
        truncated: cut || undefined,
      });
    }
  } catch (error) {
    flushNow(undefined, false, false);
    if (abort.signal.aborted) {
      patchMessage(conversationId, reply.id, {
        content: fullText || "You stopped this answer. You can continue it any time.",
        stopped: true,
      });
    } else {
      patchMessage(conversationId, reply.id, {
        content: fullText
          ? `${fullText}\n\nProfessor Zora's connection stopped. Use Finish this answer to continue.`
          : "The connection failed before Professor Zora answered. Check your network and use Retry.",
        error: "network",
      });
    }
  } finally {
    controller = null;
    liveConversationId = null;
    liveMessageId = null;
    fullText = "";
    pending = "";
    setState({ streamingId: null, streamingConversationId: null });
    persistNow();
    void syncConversation(conversationId);
  }
}

function scheduleFlush(provider: string, guarded: boolean, cached: boolean) {
  if (flushTimer || !liveConversationId || !liveMessageId) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flushNow(provider, guarded, cached);
  }, 55);
}

function flushNow(provider?: string, guarded?: boolean, cached?: boolean) {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (!liveConversationId || !liveMessageId) return;
  patchMessage(liveConversationId, liveMessageId, {
    content: fullText,
    provider: provider ?? undefined,
    guarded: guarded || undefined,
    cached: cached || undefined,
  });
}

export function zeoRegenerate(context: ZeoContext = {}): void {
  const conversation = activeConversation();
  if (!conversation || state.streamingId) return;
  const lastUserIndex = [...conversation.messages].reverse().findIndex((message) => message.role === "user");
  if (lastUserIndex === -1) return;
  const index = conversation.messages.length - 1 - lastUserIndex;
  const question = conversation.messages[index].content;
  const kept = conversation.messages.slice(0, index + 1);
  patchConversation(conversation.id, (item) => ({ ...item, messages: kept }));
  void zeoSend(question, context, { regenerate: true, appendUser: false });
}

/** Adds a local, non-AI message (for example the built-in guide) to the active thread. */
export function zeoAppendMessage(content: string, meta: { title?: string; provider?: string } = {}): void {
  hydrate();
  const conversationId = ensureActive();
  const message: ZeoMessage = {
    id: uid("m"),
    role: "assistant",
    content,
    at: new Date().toISOString(),
    provider: meta.provider ?? "local guide",
  };
  patchConversation(conversationId, (item) => ({
    ...item,
    title: item.messages.length === 0 && meta.title ? meta.title.slice(0, 60) : item.title,
    messages: [...item.messages, message],
  }));
  persistNow();
}

export function zeoContinue(context: ZeoContext = {}): void {
  void zeoSend("Continue the previous answer from where it stopped. Do not repeat the text already shown.", context);
}

/* ---------------------------------------------------------------- */
/* Account sync (multi-device)                                       */
/* ---------------------------------------------------------------- */

async function syncConversation(id: string): Promise<void> {
  const conversation = state.conversations.find((item) => item.id === id);
  if (!conversation || conversation.messages.length === 0) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) return;
  try {
    const response = await fetch("/api/zeo/sync", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        remoteId: conversation.remoteId ?? null,
        title: conversation.title,
        workspace: conversation.workspace ?? null,
        messages: conversation.messages
          .filter((message) => message.content && !message.error)
          .slice(-60)
          .map((message) => ({ role: message.role, content: message.content.slice(0, 6000), at: message.at })),
      }),
    });
    if (!response.ok) return;
    const data = (await response.json()) as { remoteId?: string; skipped?: boolean };
    if (data.remoteId && data.remoteId !== conversation.remoteId) {
      patchConversation(id, (item) => ({ ...item, remoteId: data.remoteId }));
      persistNow();
    }
  } catch {
    /* local copy is the source of truth while offline */
  }
}

/** Pulls threads from the account and merges them by remote id. */
export async function zeoPullAccount(): Promise<{ added: number; updated: number; skipped: boolean }> {
  hydrate();
  try {
    const response = await fetch("/api/zeo/sync", { cache: "no-store" });
    if (!response.ok) return { added: 0, updated: 0, skipped: true };
    const data = (await response.json()) as {
      conversations?: { remoteId: string; title: string; workspace: string | null; updatedAt: string; messages: { role: ZeoRole; content: string; at: string }[] }[];
      skipped?: boolean;
    };
    if (data.skipped) return { added: 0, updated: 0, skipped: true };
    let added = 0;
    let updated = 0;
    const next = [...state.conversations];
    for (const remote of data.conversations ?? []) {
      const existing = next.find((item) => item.remoteId === remote.remoteId);
      const messages: ZeoMessage[] = remote.messages.map((message, index) => ({
        id: `${remote.remoteId}-${index}`,
        role: message.role,
        content: message.content,
        at: message.at,
      }));
      if (existing) {
        if (new Date(remote.updatedAt).getTime() > new Date(existing.updatedAt ?? existing.at).getTime() && messages.length > existing.messages.length) {
          Object.assign(existing, { title: remote.title, messages, updatedAt: remote.updatedAt, workspace: remote.workspace ?? existing.workspace });
          updated += 1;
        }
      } else {
        next.push({
          id: uid("c"),
          remoteId: remote.remoteId,
          title: remote.title,
          at: remote.updatedAt,
          updatedAt: remote.updatedAt,
          workspace: remote.workspace ?? undefined,
          messages,
        });
        added += 1;
      }
    }
    const syncedAt = new Date().toISOString();
    setState({ conversations: next, syncedAt });
    persistNow();
    return { added, updated, skipped: false };
  } catch {
    return { added: 0, updated: 0, skipped: true };
  }
}

/* ---------------------------------------------------------------- */
/* Drafts, notes and bookmarks                                       */
/* ---------------------------------------------------------------- */

type DraftMap = Record<string, string>;

function readDrafts(): DraftMap {
  try {
    return (JSON.parse(window.localStorage.getItem(DRAFT_KEY) ?? "{}") as DraftMap) ?? {};
  } catch {
    return {};
  }
}

export function zeoGetDraft(conversationId: string | null): string {
  if (!conversationId || typeof window === "undefined") return "";
  return readDrafts()[conversationId] ?? "";
}

export function zeoSetDraft(conversationId: string | null, text: string): void {
  if (!conversationId || typeof window === "undefined") return;
  try {
    const drafts = readDrafts();
    if (text) drafts[conversationId] = text.slice(0, 8000);
    else delete drafts[conversationId];
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts));
  } catch {
    /* a full storage area must not stop typing */
  }
}

export type ZeoNote = { id: string; title: string; content: string; at: string };

export function zeoNotes(): ZeoNote[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(NOTES_KEY) ?? "[]") as ZeoNote[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function zeoSaveNote(title: string, content: string): boolean {
  if (typeof window === "undefined" || !content.trim()) return false;
  try {
    const notes = zeoNotes();
    notes.push({ id: uid("n"), title: title.slice(0, 80), content, at: new Date().toISOString() });
    window.localStorage.setItem(NOTES_KEY, JSON.stringify(notes.slice(-100)));
    return true;
  } catch {
    return false;
  }
}

export function zeoBookmark(title: string, content: string): boolean {
  if (typeof window === "undefined" || !content.trim()) return false;
  try {
    const raw = window.localStorage.getItem(BOOKMARK_KEY);
    const list = raw ? (JSON.parse(raw) as unknown[]) : [];
    list.push({ id: uid("b"), title: title.slice(0, 80), content, at: new Date().toISOString() });
    window.localStorage.setItem(BOOKMARK_KEY, JSON.stringify(list.slice(-100)));
    return true;
  } catch {
    return false;
  }
}

/* ---------------------------------------------------------------- */
/* React binding                                                     */
/* ---------------------------------------------------------------- */

function subscribe(listener: () => void): () => void {
  hydrate();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ZeoSnapshot {
  return state;
}

function getServerSnapshot(): ZeoSnapshot {
  return emptyState;
}

export function useZeo(): ZeoSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function zeoActiveConversation(snapshot: ZeoSnapshot): ZeoConversation | null {
  return snapshot.conversations.find((item) => item.id === snapshot.activeId) ?? null;
}
