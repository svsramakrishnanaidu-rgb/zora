/**
 * Small starter scaffolds. They only hold the entry point, imports and a
 * comment. No starter contains any part of the solution.
 */
import { nativeStarterFor } from "@/packages/curriculum/v2/native/starters";

const BY_TRACK: Record<string, (id: string) => string> = {
  C: (id) => `// ${id}\n#include <stdio.h>\n\nint main(void) {\n    // Write your program here.\n    return 0;\n}\n`,
  CPP: (id) => `// ${id}\n#include <iostream>\nusing namespace std;\n\nint main() {\n    // Write your program here.\n    return 0;\n}\n`,
  JAVA: (id) => `// ${id}\npublic class Main {\n    public static void main(String[] args) {\n        // Write your program here.\n    }\n}\n`,
  PY: (id) => `# ${id}\nimport sys\n\ndata = sys.stdin.read().strip()\n# Use data above, then write your code here and print the result.\n`,
  HTML: (id) => `<!-- ${id} -->\n<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <title>Page title</title>\n</head>\n<body>\n  <!-- Write your markup here. -->\n</body>\n</html>\n`,
  CSS: (id) => `/* ${id} */\n/* Write your styles here. */\n`,
  JS: (id) => `// ${id}\nconst fs = require("node:fs");\nconst data = fs.readFileSync(0, "utf8").trim();\n// Use data above, then write your code here and print the result.\n`,
  TS: (id) => `// ${id}\nimport { readFileSync } from "node:fs";\nconst data: string = readFileSync(0, "utf8").trim();\n// Use data above, then write your TypeScript code here and print the result.\n`,
  PHP: (id) => `<?php\n// ${id}\n// Write your code here.\n`,
  CS: (id) => `// ${id}\nusing System;\n\nclass Program {\n    static void Main() {\n        // Write your code here.\n    }\n}\n`,
  RB: (id) => `# ${id}\n# Write your code here.\n`,
  GO: (id) => `// ${id}\npackage main\n\nimport "fmt"\n\nfunc main() {\n    _ = fmt.Println\n    // Write your code here.\n}\n`,
  RS: (id) => `// ${id}\nfn main() {\n    // Write your code here.\n}\n`,
  KT: (id) => `// ${id}\nfun main() {\n    // Write your code here.\n}\n`,
  SQL: (id) => `-- ${id}\n-- Write your query here.\nSELECT 1;\n`,
};

export function starterFor(taskId: string): string {
  if (taskId.startsWith("LAB-")) {
    return `// ${taskId}\n// Read two comma-separated feature inputs and print the result.\nconst fs = require("node:fs");\nconst [a, b] = fs.readFileSync(0, "utf8").trim().split(",").map(Number);\n// Write the feature rule here.\nconsole.log(0);\n`;
  }
  const native = nativeStarterFor(taskId);
  if (native) return native;
  const track = taskId.split("-")[0];
  if (track && BY_TRACK[track]) return BY_TRACK[track](taskId);
  return `// ${taskId}\n// Write your code here.\n`;
}

/** Editor language for CodeMirror. */
export function editorLanguageFor(taskIdOrTrack: string): string {
  const key = taskIdOrTrack.startsWith("LAB-")
    ? "javascript"
    : ({
        C: "cpp",
        CPP: "cpp",
        JAVA: "java",
        PY: "python",
        HTML: "html",
        CSS: "css",
        JS: "javascript",
        TS: "typescript",
        SQL: "sql",
      }[taskIdOrTrack.split("-")[0]] ?? "javascript");
  return key;
}
