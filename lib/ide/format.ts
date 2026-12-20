export type FormatResult = { code: string; changed: boolean; note: string };

/**
 * Small tidy pass: spaces, indentation and blank lines.
 * This is not a full formatter such as Prettier, and the UI says so.
 */
export function tidy(code: string, language: string): FormatResult {
  const before = code;
  let lines = code.replace(/\t/g, "  ").split("\n").map((line) => line.replace(/[ \t]+$/, ""));
  let depth = 0;
  let inBlockComment = false;

  lines = lines.map((line) => {
    const trimmed = line.trim();
    let out = line;
    if (["javascript", "typescript", "css", "c", "cpp", "java", "csharp", "go", "rust", "kotlin"].includes(language)) {
      const closesFirst = /^[}\])]/.test(trimmed);
      if (closesFirst) depth = Math.max(0, depth - 1);
      out = trimmed.length === 0 ? "" : `${"  ".repeat(depth)}${trimmed}`;
      if (!closesFirst) {
        const opens = (trimmed.match(/[{[(]/g) ?? []).length;
        const closes = (trimmed.match(/[}\])]/g) ?? []).length;
        depth = Math.max(0, depth + opens - closes);
      } else {
        const opens = (trimmed.match(/[{[(]/g) ?? []).length;
        const closes = (trimmed.match(/[}\])]/g) ?? []).length - 1;
        depth = Math.max(0, depth + opens - closes);
      }
    }
    if (trimmed.startsWith("/*")) inBlockComment = true;
    if (inBlockComment && trimmed.endsWith("*/")) inBlockComment = false;
    return out;
  });

  const collapsed: string[] = [];
  for (const line of lines) {
    if (line === "" && collapsed[collapsed.length - 1] === "") continue;
    collapsed.push(line);
  }
  const result = `${collapsed.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;

  return {
    code: result,
    changed: result !== before,
    note: "Spacing, indentation and blank lines only. This is not a full formatter.",
  };
}
