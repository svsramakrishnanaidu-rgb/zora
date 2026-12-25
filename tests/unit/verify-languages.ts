/**
 * End-to-end grading check for the first task of all 15 active languages:
 * correct, incorrect and incomplete submissions. Run:
 *   bun tests/unit/verify-languages.ts
 *
 * Compiled languages use the isolated Paiza runner when no local runtime is
 * installed. Python, JavaScript and TypeScript use local runtimes.
 */
import { gradeCodeTask, runTaskCode } from "@/services/execution/exec-graders";

let passed = 0;
const failures: string[] = [];
function check(name: string, condition: boolean, detail?: unknown) {
  if (condition) passed += 1;
  else failures.push(`${name}${detail === undefined ? "" : " -> " + JSON.stringify(detail).slice(0, 500)}`);
}

const CASES: Record<string, { correct: string; wrong: string }> = {
  "C-001": {
    correct: `#include <stdio.h>\nint main(void){char s[100]; if(scanf("%99s",s)==1) printf("Hi %s",s); return 0;}\n`,
    wrong: `#include <stdio.h>\nint main(void){printf("wrong"); return 0;}\n`,
  },
  "CPP-001": {
    correct: `#include <iostream>\n#include <string>\nint main(){std::string s; std::cin>>s; std::cout<<"Hi "<<s<<std::endl;}\n`,
    wrong: `#include <iostream>\nint main(){std::cout<<"wrong"<<std::endl;}\n`,
  },
  "JAVA-001": {
    correct: `import java.util.*; public class Main { public static void main(String[] a){ Scanner s=new Scanner(System.in); System.out.println("Hi "+s.nextLine()); }}\n`,
    wrong: `public class Main { public static void main(String[] a){ System.out.println("wrong"); }}\n`,
  },
  "PY-001": {
    correct: `import sys\nprint("Hi", sys.stdin.read().strip())\n`,
    wrong: `print("wrong")\n`,
  },
  "JS-001": {
    correct: `const data=require("node:fs").readFileSync(0,"utf8").trim(); console.log("Study desk - "+data);\n`,
    wrong: `console.log("wrong");\n`,
  },
  "TS-001": {
    correct: `export function formatTicket(name: string): string { return "Ticket - " + name; }`,
    wrong: `export const formatTicket = (name: any) => name;`,
  },
  "PHP-001": {
    correct: `<?php $s=trim(fgets(STDIN)); echo "Paper shop - ".$s;\n`,
    wrong: `<?php echo "wrong";\n`,
  },
  "CS-001": {
    correct: `using System; class Program { static void Main(){ Console.WriteLine("Reading room - "+Console.ReadLine()); }}\n`,
    wrong: `using System; class Program { static void Main(){ Console.WriteLine("wrong"); }}\n`,
  },
  "RB-001": {
    correct: `puts "Art studio - "+STDIN.read.strip\n`,
    wrong: `puts "wrong"\n`,
  },
  "GO-001": {
    correct: `package main\nimport "fmt"\nfunc main(){var s string; fmt.Scan(&s); fmt.Println("Dispatch - "+s)}\n`,
    wrong: `package main\nimport "fmt"\nfunc main(){fmt.Println("wrong")}\n`,
  },
  "RS-001": {
    correct: `use std::io::{self,Read}; fn main(){let mut s=String::new(); io::stdin().read_to_string(&mut s).unwrap(); println!("Sensor room - {}", s.trim());}\n`,
    wrong: `fn main(){println!("wrong");}\n`,
  },
  "KT-001": {
    correct: "import java.util.*\nfun main(){ val s = Scanner(System.`in`).nextLine(); println(\"Daily goals - \" + s) }\n",
    wrong: `fun main(){ println("wrong") }\n`,
  },
  "HTML-001": {
    correct: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Study log</title></head><body><p>Seven notes from this week.</p></body></html>`,
    wrong: `<!doctype html><title>Other</title><body>My desk</body>`,
  },
  "CSS-001": {
    correct: `p { color: blue; }`,
    wrong: `h1 { color: blue; }`,
  },
  "SQL-001": {
    correct: `SELECT id FROM products ORDER BY id;`,
    wrong: `SELECT name FROM products ORDER BY id;`,
  },
};

async function main() {
  for (const [taskId, item] of Object.entries(CASES)) {
    const correct = await gradeCodeTask(taskId, item.correct);
    check(`${taskId} correct passes`, correct.status === "passed" && correct.results.length > 0 && correct.results.every((row) => row.pass), correct);
    const wrong = await gradeCodeTask(taskId, item.wrong);
    check(`${taskId} wrong fails`, wrong.status === "failed" && wrong.results.some((row) => !row.pass), wrong);
    const incomplete = await gradeCodeTask(taskId, "   \n");
    check(`${taskId} incomplete fails`, incomplete.status === "failed", incomplete);
  }

  // Hardcoded sample-only answer: public checks pass, hidden checks fail.
  const hardcoded = await gradeCodeTask(
    "PY-001",
    `import sys\nd=sys.stdin.read().strip()\nprint({"Kavi":"Hi Kavi","Jo":"Hi Jo","Z7":"Hi Z7"}.get(d,""))\n`,
  );
  check(
    "hardcoded sample-only answer is detected",
    hardcoded.status === "failed" && /hardcoded/i.test(hardcoded.message),
    hardcoded,
  );

  // Run endpoint helper: stdin, compile error and runtime error.
  const pyRun = await runTaskCode("PY-001", `import sys\nprint("Hi", sys.stdin.read().strip())`, "Zora");
  check("Python Run uses custom stdin", pyRun.ok && pyRun.stdout.trim() === "Hi Zora", pyRun);
  const cppCompile = await runTaskCode("CPP-001", `int main(){ this is not c++ }`, "Zora");
  check("C++ compile error is reported", !cppCompile.ok && cppCompile.compileError.length > 0, cppCompile);
  const pyRuntime = await runTaskCode("PY-001", `raise ValueError("boom")`, "Zora");
  check("Python runtime error is reported", !pyRuntime.ok && pyRuntime.runError.length > 0, pyRuntime);

  console.log(`verify-languages: ${passed} checks passed, ${failures.length} failed`);
  for (const item of failures) console.error("FAIL " + item);
  if (failures.length > 0) process.exit(1);
  console.log("OK verify-languages");
}

main().catch((error) => {
  console.error("verify-languages crashed:", error);
  process.exit(1);
});
