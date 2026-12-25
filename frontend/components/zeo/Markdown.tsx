"use client";

import { memo, useMemo, useState, type ReactNode } from "react";
import { Check, Copy } from "@phosphor-icons/react";

type Block =
  | { kind: "p"; text: string }
  | { kind: "h"; level: number; text: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; lang: string; code: string }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "math"; text: string }
  | { kind: "hr" };

const INLINE =
  /(\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`]+`|\[[^\]]+\]\((?:https?:\/\/|mailto:)[^\s)]+\)|(?:https?:\/\/)[^\s)]+|\\\(.*?\\\)|\\\[.*?\\\]|\$\$[^$]+\$\$|\$[^$\n]+\$)/g;

const SUP: Record<string, string> = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹",
  n: "ⁿ",
  "+": "⁺",
  "-": "⁻",
  i: "ⁱ",
};

/** Turns 3n^{2} into 3n² and drops LaTeX delimiters. */
function prettyMath(input: string): string {
  return input
    .replace(/^\\\(|\\\)$/g, "")
    .replace(/^\\\[|\\\]$/g, "")
    .replace(/^\$\$|\$\$$/g, "")
    .replace(/\^\{?([0-9n+\-i]+)\}?/g, (_match, body: string) =>
      [...body].map((character) => SUP[character] ?? character).join(""),
    )
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "·")
    .replace(/\\le/g, "≤")
    .replace(/\\ge/g, "≥")
    .replace(/\\to/g, "→")
    .replace(/\\infty/g, "∞")
    .replace(/\\;|\\,/g, " ")
    .trim();
}

function inline(text: string, keyBase: string): ReactNode[] {
  const parts = text.split(INLINE);
  return parts.map((part, index) => {
    const key = `${keyBase}-${index}`;
    if (!part) return null;
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return (
        <strong key={key} className="font-semibold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={key} className="rounded border border-line-soft bg-[#070c16] px-1.5 py-0.5 font-mono text-[0.9em] text-cyan">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      part.startsWith("$$") ||
      part.startsWith("\\(") ||
      part.startsWith("\\[") ||
      (part.startsWith("$") && part.endsWith("$"))
    ) {
      return (
        <span key={key} className="rounded bg-[#0b1424] px-1 py-0.5 font-mono text-[0.95em] text-[#c4b0ff]">
          {prettyMath(part)}
        </span>
      );
    }
    const bareUrl = /^(https?:\/\/[^\s)]+)$/.exec(part);
    if (bareUrl) {
      return (
        <a
          key={key}
          href={bareUrl[1]}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-cyan underline decoration-line underline-offset-2 hover:text-ink break-all"
        >
          {bareUrl[1]}
        </a>
      );
    }
    const link = /^\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)$/.exec(part);
    if (link) {
      return (
        <a
          key={key}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="text-cyan underline decoration-line underline-offset-2 hover:text-ink"
        >
          {link[1]}
        </a>
      );
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <span key={key}>{part}</span>;
  });
}

function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function parse(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = /^\s*(```|~~~)\s*([\w+-]*)\s*$/.exec(line);
    if (fence) {
      const marker = fence[1];
      const lang = fence[2] || "";
      const buffer: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith(marker)) {
        buffer.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ kind: "code", lang, code: buffer.join("\n") });
      continue;
    }

    if (/^\s*(\$\$|\\\[)\s*$/.test(line)) {
      const close = /^\s*(\$\$|\\\])\s*$/;
      const buffer: string[] = [];
      index += 1;
      while (index < lines.length && !close.test(lines[index])) {
        buffer.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push({ kind: "math", text: buffer.join("\n") });
      continue;
    }

    if (/^\s*\$\$.+\$\$\s*$/.test(line)) {
      blocks.push({ kind: "math", text: line.trim().slice(2, -2) });
      index += 1;
      continue;
    }

    if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
      blocks.push({ kind: "hr" });
      index += 1;
      continue;
    }

    const heading = /^\s*(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({ kind: "h", level: heading[1].length, text: heading[2].trim() });
      index += 1;
      continue;
    }

    if (/^\s*>/.test(line)) {
      const buffer: string[] = [];
      while (index < lines.length && /^\s*>/.test(lines[index])) {
        buffer.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push({ kind: "quote", text: buffer.join("\n") });
      continue;
    }

    if (line.includes("|") && index + 1 < lines.length && /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index + 1]) && lines[index + 1].includes("-")) {
      const head = splitRow(line);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }
      blocks.push({ kind: "table", head, rows });
      continue;
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*+]\s+/, ""));
        index += 1;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+[.)]\s+/, ""));
        index += 1;
      }
      blocks.push({ kind: "ol", items });
      continue;
    }

    const paragraph: string[] = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^\s*(#{1,6})\s+/.test(lines[index]) &&
      !/^\s*(```|~~~)/.test(lines[index]) &&
      !/^\s*[-*+]\s+/.test(lines[index]) &&
      !/^\s*\d+[.)]\s+/.test(lines[index]) &&
      !/^\s*>/.test(lines[index])
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    blocks.push({ kind: "p", text: paragraph.join(" ") });
  }

  return blocks;
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard access can be blocked */
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-[#1e2c47] bg-[#070c16]">
      <div className="flex items-center justify-between gap-2 border-b border-[#1e2c47] bg-[#0a1120] px-3 py-1.5">
        <span className="font-mono text-[11px] tracking-wide text-dim uppercase">{lang || "code"}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted hover:text-ink"
          aria-label="Copy this code block"
        >
          {copied ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="max-w-full overflow-x-auto px-3 py-3 font-mono text-[13px] leading-[1.65] text-[#dbe7ff]">
        <code className="whitespace-pre">{code}</code>
      </pre>
    </div>
  );
}

function BlockView({ block, index }: { block: Block; index: number }) {
  const key = `b${index}`;
  switch (block.kind) {
    case "h": {
      const size =
        block.level <= 2 ? "heading-6 mt-5 mb-2" : block.level === 3 ? "title-1 mt-4 mb-1.5" : "title-2 mt-3 mb-1";
      return (
        <p key={key} className={`${size} text-ink`}>
          {inline(block.text, key)}
        </p>
      );
    }
    case "ul":
      return (
        <ul key={key} className="my-2 list-disc space-y-1.5 pl-5">
          {block.items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`} className="pl-1">
              {inline(item, `${key}-${itemIndex}`)}
            </li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={key} className="my-2 list-decimal space-y-1.5 pl-5">
          {block.items.map((item, itemIndex) => (
            <li key={`${key}-${itemIndex}`} className="pl-1">
              {inline(item, `${key}-${itemIndex}`)}
            </li>
          ))}
        </ol>
      );
    case "quote":
      return (
        <blockquote key={key} className="my-3 border-l-2 border-electric pl-3 text-muted">
          {inline(block.text, key)}
        </blockquote>
      );
    case "code":
      return <CodeBlock key={key} lang={block.lang} code={block.code} />;
    case "math":
      return (
        <div
          key={key}
          className="my-3 max-w-full overflow-x-auto rounded-lg border border-line-soft bg-[#0b1424] px-4 py-3 font-mono text-[15px] leading-7 whitespace-pre-wrap text-[#e3ecff]"
        >
          {prettyMath(block.text)}
        </div>
      );
    case "hr":
      return <hr key={key} className="my-4 border-line-soft" />;
    case "table":
      return (
        <div key={key} className="my-3 max-w-full overflow-x-auto rounded-lg border border-line-soft">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-[#101a2e]">
              <tr>
                {block.head.map((cell, cellIndex) => (
                  <th key={`${key}-h-${cellIndex}`} className="border-b border-line-soft px-3 py-2 font-semibold text-ink">
                    {inline(cell, `${key}-h-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={`${key}-r-${rowIndex}`} className="odd:bg-[#0b1322]">
                  {row.map((cell, cellIndex) => (
                    <td key={`${key}-r-${rowIndex}-${cellIndex}`} className="border-b border-line-soft/60 px-3 py-2 text-muted">
                      {inline(cell, `${key}-r-${rowIndex}-${cellIndex}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    default:
      return (
        <p key={key} className="my-2">
          {inline(block.text, key)}
        </p>
      );
  }
}

export const Markdown = memo(function Markdown({ text }: { text: string }) {
  const blocks = useMemo(() => parse(text), [text]);
  return <div className="zeo-markdown">{blocks.map((block, index) => BlockView({ block, index }))}</div>;
});
