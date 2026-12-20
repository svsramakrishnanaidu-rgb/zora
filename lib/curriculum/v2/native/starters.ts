/** Safe editor scaffolds for the native language-feature tasks (no solution code). */
export function nativeStarterFor(taskId: string): string | null {
  const match = /^([A-Z]+)-(\\d{3})$/.exec(taskId);
  if (!match) return null;
  const track = match[1];
  const n = Number(match[2]);
  if (n < 41 || n > 60) return null;
  switch (track) {
    case "JS":
      return `// ${taskId}\\n// Follow the Task API in the question. Export the named function or class.\\n`;
    case "PHP":
      return `<?php\\ndeclare(strict_types=1);\\n\\n// ${taskId}\\n// Follow the Task API in the question.\\n`;
    case "RB":
      return `# ${taskId}\\n# Follow the Task API in the question.\\n`;
    case "GO":
      return `package practice\\n\\n// ${taskId}\\n// Follow the Task API in the question.\\n`;
    case "CS":
      return `#nullable enable\\nusing System;\\nusing System.Linq;\\nusing System.Collections.Generic;\\n\\n// ${taskId}\\n// Follow the Task API in the question.\\n`;
    default:
      return null;
  }
}
