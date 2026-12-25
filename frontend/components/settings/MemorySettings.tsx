"use client";

import { useEffect, useMemo, useState } from "react";
import { Brain, PencilSimple, Trash } from "@phosphor-icons/react";
import { Badge, Button, Panel } from "@/frontend/components/ui";
import { toast } from "@/frontend/components/Toaster";
import {
  MEMORY_KINDS,
  addMemory,
  clearMemory,
  deleteMemory,
  memoryForPrompt,
  memoryState,
  setMemoryEnabled,
  setPrivateMode,
  updateMemory,
  type MemoryKind,
  type MemoryState,
} from "@/frontend/lib/zeo/memory";

export function MemorySettings() {
  const [state, setState] = useState<MemoryState>({ enabled: true, privateMode: false, items: [] });
  const [kind, setKind] = useState<MemoryKind>("goal");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [preview, setPreview] = useState("recursion arrays");

  useEffect(() => {
    setState(memoryState());
  }, []);

  const previewItems = useMemo(() => memoryForPrompt(preview), [preview, state]);

  const add = () => {
    if (!text.trim()) return;
    setState(addMemory(kind, text));
    setText("");
    toast("Memory saved.");
  };

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Brain size={18} className="text-cyan" aria-hidden="true" />
          <h2 className="heading-6">What Professor Zora remembers</h2>
          <Badge tone={state.enabled && !state.privateMode ? "mint" : "neutral"}>
            {state.privateMode ? "Private conversation" : state.enabled ? "Personalisation on" : "Personalisation off"}
          </Badge>
        </div>
        <p className="caption-2 mt-2 max-w-[640px] text-muted">
          Memory holds facts you choose: your goal, level, language, teaching style, weak topics and recurring mistakes. Professor Zora sends only the few entries that match the current question. It never sends this whole list.
        </p>
        <div className="mt-3 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={state.enabled}
              onChange={(event) => {
                setState(setMemoryEnabled(event.target.checked));
                toast(event.target.checked ? "Personalisation on." : "Personalisation off. Nothing is remembered.");
              }}
              className="h-4 w-4 accent-[#2bd4e8]"
            />
            Use memory in answers
          </label>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={state.privateMode}
              onChange={(event) => {
                setState(setPrivateMode(event.target.checked));
                toast(event.target.checked ? "Private mode on. Memory is not sent and new chats are not saved to the account." : "Private mode off.");
              }}
              className="h-4 w-4 accent-[#2bd4e8]"
            />
            Private conversation
          </label>
        </div>
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Add a memory</h2>
        <div className="mt-2 flex flex-col gap-1.5 sm:flex-row">
          <label htmlFor="memory-kind" className="sr-only">Memory type</label>
          <select
            id="memory-kind"
            value={kind}
            onChange={(event) => setKind(event.target.value as MemoryKind)}
            className="rounded-lg border border-line bg-abyss px-2 py-2 text-sm text-ink sm:w-[190px]"
          >
            {MEMORY_KINDS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          <label htmlFor="memory-text" className="sr-only">Memory text</label>
          <input
            id="memory-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") add();
            }}
            maxLength={240}
            placeholder={MEMORY_KINDS.find((item) => item.id === kind)?.hint}
            className="min-w-0 flex-1 rounded-lg border border-line bg-abyss px-2 py-2 text-sm text-ink placeholder:text-dim"
          />
          <Button size="sm" onClick={add} disabled={!text.trim()}>Save</Button>
        </div>
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Saved memories ({state.items.length})</h2>
        {state.items.length === 0 ? (
          <p className="caption-2 mt-2 text-muted">Nothing saved. Professor Zora uses only the current conversation.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line-soft">
            {state.items.map((item) => (
              <li key={item.id} className="py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="neutral">{MEMORY_KINDS.find((row) => row.id === item.kind)?.label ?? item.kind}</Badge>
                  {editing === item.id ? (
                    <>
                      <input
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        maxLength={240}
                        className="min-w-[200px] flex-1 rounded-lg border border-line bg-abyss px-2 py-1 text-sm text-ink"
                        aria-label="Edit memory"
                      />
                      <Button size="sm" onClick={() => { setState(updateMemory(item.id, draft)); setEditing(null); toast("Memory updated."); }}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                    </>
                  ) : (
                    <>
                      <span className="body-6 min-w-0 flex-1 text-ink">{item.text}</span>
                      <Button size="sm" variant="ghost" aria-label="Edit memory" onClick={() => { setEditing(item.id); setDraft(item.text); }}>
                        <PencilSimple size={13} aria-hidden="true" />
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Delete memory" onClick={() => { setState(deleteMemory(item.id)); toast("Memory deleted."); }}>
                        <Trash size={13} aria-hidden="true" />
                      </Button>
                    </>
                  )}
                </div>
                <p className="caption-5 mt-1 text-dim">
                  Saved {new Date(item.at).toLocaleDateString()}
                  {item.expiresAt ? ` · expires ${new Date(item.expiresAt).toLocaleDateString()}` : " · no expiry"}
                </p>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => { setState(clearMemory()); toast("All memories deleted."); }} disabled={state.items.length === 0}>
            Clear all memory
          </Button>
        </div>
      </Panel>

      <Panel className="p-4">
        <h2 className="heading-6">Preview: what would be sent</h2>
        <p className="caption-2 mt-1 text-muted">Type a question to see the memory lines that would go with it.</p>
        <input
          value={preview}
          onChange={(event) => setPreview(event.target.value)}
          className="mt-2 w-full rounded-lg border border-line bg-abyss px-2 py-2 text-sm text-ink"
          aria-label="Preview question"
        />
        {previewItems.length === 0 || !state.enabled || state.privateMode ? (
          <p className="caption-2 mt-2 text-dim">No memory line would be sent.</p>
        ) : (
          <ul className="mt-2 space-y-1">
            {previewItems.map((line) => <li key={line} className="caption-2 rounded border border-line-soft bg-abyss px-2 py-1 text-muted">{line}</li>)}
          </ul>
        )}
      </Panel>
    </div>
  );
}
