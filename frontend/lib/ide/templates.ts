export type StudioLang =
  | "javascript"
  | "typescript"
  | "python"
  | "sql"
  | "html"
  | "css"
  | "react"
  | "c"
  | "cpp"
  | "java"
  | "csharp"
  | "go"
  | "rust"
  | "kotlin"
  | "php"
  | "ruby";

export type RunKind = "browser-js" | "browser-python" | "browser-sql" | "browser-web" | "remote" | "unavailable";

export type LanguageInfo = {
  id: StudioLang;
  label: string;
  extension: string;
  kind: RunKind;
  remoteName?: string;
  starter: string;
  note: string;
};

const JS = `// JavaScript runs in an isolated frame with a 2.5 second limit.
// INPUT holds the text from the Input box, when you type one.
const rewards = [50, 75, 100];
const total = rewards.reduce((sum, value) => sum + value, 0);
console.log("Total XP:", total);
`;

const TS = `// TypeScript needs a compiler. Connect a code service to run it.
type Reward = { id: number; xp: number };

const rewards: Reward[] = [
  { id: 1, xp: 50 },
  { id: 2, xp: 75 },
];

console.log(rewards.reduce((sum, reward) => sum + reward.xp, 0));
`;

const PY = `# Python runs in your browser through Pyodide.
# The first run downloads the engine, so it can take a moment.
names = ["Asha", "Bilal", "Chen"]
for name in names:
    print(f"Hunter {name} is ready")
`;

const SQL = `-- Tables: players(id, name, xp), tasks(id, title, owner, done)
SELECT name, xp FROM players ORDER BY xp DESC;
`;

const HTML = `<!doctype html>
<html>
  <head>
    <style>
      body { font-family: system-ui, sans-serif; margin: 24px; color: #101828; }
      .card { border: 1px solid #d8d8e8; border-radius: 12px; padding: 16px; max-width: 420px; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Quest board</h1>
      <ul><li>Explore arrays</li><li>Build a page</li></ul>
    </div>
  </body>
</html>
`;

const CSS = `/* CSS runs against a small sample page. */
body {
  font-family: system-ui, sans-serif;
  background: #f6f8fc;
}

.card {
  border: 1px solid #c7d2e3;
  border-radius: 12px;
  padding: 16px;
}
`;

const REACT = `// React needs a bundler and a running server. It is not available here.
export default function Board() {
  return <h1>Quest board</h1>;
}
`;

const C = `#include <stdio.h>

int main(void) {
  int rewards[] = {50, 75, 100};
  int total = 0;
  for (int i = 0; i < 3; i++) total += rewards[i];
  printf("Total XP: %d\\n", total);
  return 0;
}
`;

const CPP = `#include <iostream>
#include <vector>

int main() {
  std::vector<int> rewards = {50, 75, 100};
  int total = 0;
  for (int value : rewards) total += value;
  std::cout << "Total XP: " << total << std::endl;
  return 0;
}
`;

const JAVA = `public class Main {
  public static void main(String[] args) {
    int[] rewards = {50, 75, 100};
    int total = 0;
    for (int value : rewards) total += value;
    System.out.println("Total XP: " + total);
  }
}
`;

const CSHARP = `using System;

class Program {
  static void Main() {
    int[] rewards = {50, 75, 100};
    int total = 0;
    foreach (int value in rewards) total += value;
    Console.WriteLine($"Total XP: {total}");
  }
}
`;

const GO = `package main

import "fmt"

func main() {
  rewards := []int{50, 75, 100}
  total := 0
  for _, value := range rewards {
    total += value
  }
  fmt.Println("Total XP:", total)
}
`;

const RUST = `fn main() {
    let rewards = [50, 75, 100];
    let total: i32 = rewards.iter().sum();
    println!("Total XP: {}", total);
}
`;

const KOTLIN = `fun main() {
    val rewards = listOf(50, 75, 100)
    println("Total XP: \${rewards.sum()}")
}
`;

const PHP = `<?php
$rewards = [50, 75, 100];
echo "Total XP: " . array_sum($rewards) . "\\n";
`;

const RUBY = `rewards = [50, 75, 100]
puts "Total XP: #{rewards.sum}"
`;

export const LANGUAGES: LanguageInfo[] = [
  { id: "javascript", label: "JavaScript", extension: "js", kind: "browser-js", starter: JS, note: "Runs in a sandboxed frame, 2.5 s limit." },
  { id: "typescript", label: "TypeScript", extension: "ts", kind: "remote", remoteName: "typescript", starter: TS, note: "Needs a code service to compile." },
  { id: "python", label: "Python", extension: "py", kind: "browser-python", starter: PY, note: "Pyodide engine, loaded from a CDN." },
  { id: "sql", label: "SQL", extension: "sql", kind: "browser-sql", starter: SQL, note: "sql.js engine with seeded tables." },
  { id: "html", label: "HTML", extension: "html", kind: "browser-web", starter: HTML, note: "Preview in a sandboxed frame." },
  { id: "css", label: "CSS", extension: "css", kind: "browser-web", starter: CSS, note: "Applied to a sample page." },
  { id: "react", label: "React", extension: "jsx", kind: "unavailable", starter: REACT, note: "Needs a bundler. Not available in this build." },
  { id: "c", label: "C", extension: "c", kind: "remote", remoteName: "c", starter: C, note: "Needs a code service." },
  { id: "cpp", label: "C++", extension: "cpp", kind: "remote", remoteName: "cpp", starter: CPP, note: "Needs a code service." },
  { id: "java", label: "Java", extension: "java", kind: "remote", remoteName: "java", starter: JAVA, note: "Needs a code service." },
  { id: "csharp", label: "C#", extension: "cs", kind: "remote", remoteName: "csharp", starter: CSHARP, note: "Needs a code service." },
  { id: "go", label: "Go", extension: "go", kind: "remote", remoteName: "go", starter: GO, note: "Needs a code service." },
  { id: "rust", label: "Rust", extension: "rs", kind: "remote", remoteName: "rust", starter: RUST, note: "Needs a code service." },
  { id: "kotlin", label: "Kotlin", extension: "kt", kind: "remote", remoteName: "kotlin", starter: KOTLIN, note: "Needs a code service." },
  { id: "php", label: "PHP", extension: "php", kind: "remote", remoteName: "php", starter: PHP, note: "Needs a code service." },
  { id: "ruby", label: "Ruby", extension: "rb", kind: "remote", remoteName: "ruby", starter: RUBY, note: "Needs a code service." },
];

export function languageInfo(id: StudioLang): LanguageInfo {
  return LANGUAGES.find((item) => item.id === id) ?? LANGUAGES[0];
}
