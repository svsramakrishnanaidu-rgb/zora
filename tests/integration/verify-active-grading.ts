/**
 * Runtime grading regression across all 15 active languages through the real
 * POST /api/curriculum/check endpoint. PLS/TSQL are archived and excluded.
 * Run: bun tests/integration/verify-active-grading.ts (server on 127.0.0.1:3102)
 */
export {};

const BASE = "http://127.0.0.1:3102";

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
    correct: 'export function formatTicket(name: string): string { return "Ticket - " + name; }\n',
    wrong: `export function formatTicket(name: string): string { return "wrong"; }\n`,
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
    correct: `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Study log</title></head><body><main><p>Seven notes from this week.</p></main></body></html>`,
    wrong: `<!doctype html><title>Other</title><body><h1>Study log</h1></body>`,
  },
  "CSS-001": {
    correct: `p { color: blue; }`,
    wrong: `h1 { color: blue; }`,
  },
  "SQL-001": {
    correct: `SELECT id FROM products ORDER BY id;`,
    wrong: `SELECT 99 AS id;`,
  },
};

const results: { taskId: string; correct: string; wrong: string; incomplete: string; publicRows: number; error?: string }[] = [];
let failures = 0;

async function post(taskId: string, code: string) {
  const res = await fetch(`${BASE}/api/curriculum/check`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ taskId, code }),
    signal: AbortSignal.timeout(90_000),
  });
  return { http: res.status, body: (await res.json()) as any };
}

const selected = Object.entries(CASES).filter(([id]) => !process.argv[2] || process.argv[2] === id);
for (const [taskId, item] of selected) {
  const row = { taskId, correct: "pending", wrong: "pending", incomplete: "pending", publicRows: 0 } as (typeof results)[number];
  try {
    const good = await post(taskId, item.correct);
    row.correct = good.body?.status ?? `http-${good.http}`;
    row.publicRows = Array.isArray(good.body?.results) ? good.body.results.length : 0;
    if (!(good.http === 200 && good.body?.status === "passed" && row.publicRows > 0 && good.body.results.every((r: any) => r.pass))) {
      row.error = good.body?.message ?? JSON.stringify(good.body).slice(0, 300);
    }
    const wrong = await post(taskId, item.wrong);
    row.wrong = wrong.body?.status ?? `http-${wrong.http}`;
    if (!(wrong.http === 200 && wrong.body?.status === "failed")) row.error = (row.error ? row.error + " | " : "") + "wrong: " + (wrong.body?.message ?? "did not fail");
    const blank = await post(taskId, "   \n");
    row.incomplete = blank.body?.status ?? `http-${blank.http}`;
    if (!(blank.http === 200 && blank.body?.status === "failed")) row.error = (row.error ? row.error + " | " : "") + "incomplete: " + (blank.body?.message ?? "did not fail");
  } catch (error) {
    row.error = error instanceof Error ? error.message : String(error);
  }
  const ok = row.correct === "passed" && row.wrong === "failed" && row.incomplete === "failed" && !row.error;
  if (!ok) failures += 1;
  results.push(row);
  console.log(`${ok ? "PASS" : "FAIL"} ${taskId} ${row.correct}/${row.wrong}/${row.incomplete}${row.error ? " :: " + row.error : ""}`);
}

console.log(`verify-active-grading: ${selected.length - failures}/${selected.length} languages passed`);
if (failures) process.exit(1);
console.log("OK verify-active-grading");
