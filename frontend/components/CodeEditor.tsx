"use client";

import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { indentWithTab } from "@codemirror/commands";

const theme = EditorView.theme(
  {
    "&": {
      backgroundColor: "#0a1120",
      color: "#e6edf9",
      fontSize: "var(--editor-size, 14px)",
      height: "100%",
    },
    ".cm-content": {
      fontFamily: "var(--font-jetbrains), ui-monospace, monospace",
      padding: "12px 0",
      caretColor: "#00f5ff",
    },
    ".cm-line": { padding: "0 12px 0 8px" },
    ".cm-gutters": {
      backgroundColor: "#0a1120",
      color: "#4e5f80",
      border: "none",
      fontFamily: "var(--font-jetbrains), ui-monospace, monospace",
    },
    ".cm-activeLine": { backgroundColor: "#101c31" },
    ".cm-activeLineGutter": { backgroundColor: "#101c31", color: "#8fa3c8" },
    "&.cm-focused": { outline: "none" },
    ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": {
      backgroundColor: "#1d3a5c",
    },
    ".cm-cursor": { borderLeftColor: "#00f5ff" },
    ".cm-scroller": { overflow: "auto" },
    ".cm-tooltip": { backgroundColor: "#121b30", border: "1px solid #223052" },
  },
  { dark: true },
);

async function languageFor(lang: string) {
  switch (lang) {
    case "html":
      return (await import("@codemirror/lang-html")).html();
    case "css":
      return (await import("@codemirror/lang-css")).css();
    case "python":
      return (await import("@codemirror/lang-python")).python();
    case "sql":
      return (await import("@codemirror/lang-sql")).sql();
    case "java":
      return (await import("@codemirror/lang-java")).java();
    case "cpp":
      return (await import("@codemirror/lang-cpp")).cpp();
    case "typescript":
      return (await import("@codemirror/lang-javascript")).javascript({ typescript: true });
    default:
      return (await import("@codemirror/lang-javascript")).javascript();
  }
}

export function CodeEditor({
  value,
  language,
  fontSize,
  onChange,
  onRunShortcut,
  onCheckShortcut,
  ariaLabel,
}: {
  value: string;
  language: string;
  fontSize: number;
  onChange: (value: string) => void;
  onRunShortcut?: () => void;
  onCheckShortcut?: () => void;
  ariaLabel: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const langCompartment = useRef(new Compartment());
  const sizeCompartment = useRef(new Compartment());
  const changeRef = useRef(onChange);
  const runRef = useRef(onRunShortcut);
  const checkRef = useRef(onCheckShortcut);

  changeRef.current = onChange;
  runRef.current = onRunShortcut;
  checkRef.current = onCheckShortcut;

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [
        basicSetup,
        keymap.of([
          indentWithTab,
          {
            key: "Shift-Mod-Enter",
            preventDefault: true,
            run: () => {
              checkRef.current?.();
              return true;
            },
          },
          {
            key: "Mod-Enter",
            preventDefault: true,
            run: () => {
              runRef.current?.();
              return true;
            },
          },
        ]),
        theme,
        sizeCompartment.current.of(EditorView.theme({ "&": { fontSize: `${fontSize}px` } })),
        langCompartment.current.of([]),
        EditorView.contentAttributes.of({ "aria-label": ariaLabel, spellcheck: "false", autocapitalize: "off" }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) changeRef.current(update.state.doc.toString());
        }),
      ],
    });
    const instance = new EditorView({ state, parent: host.current });
    view.current = instance;
    let cancelled = false;
    languageFor(language).then((extension) => {
      if (cancelled || !view.current) return;
      view.current.dispatch({ effects: langCompartment.current.reconfigure(extension) });
    });
    return () => {
      cancelled = true;
      instance.destroy();
      view.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const instance = view.current;
    if (!instance) return;
    const current = instance.state.doc.toString();
    if (current !== value) {
      instance.dispatch({ changes: { from: 0, to: current.length, insert: value } });
    }
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({
      effects: sizeCompartment.current.reconfigure(EditorView.theme({ "&": { fontSize: `${fontSize}px` } })),
    });
  }, [fontSize]);

  useEffect(() => {
    let cancelled = false;
    languageFor(language).then((extension) => {
      if (cancelled) return;
      view.current?.dispatch({ effects: langCompartment.current.reconfigure(extension) });
    });
    return () => {
      cancelled = true;
    };
  }, [language]);

  return <div ref={host} className="h-full min-h-[240px] overflow-hidden" />;
}
