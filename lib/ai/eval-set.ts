/**
 * A small, repeatable accuracy set for Professor Zora.
 *
 * Each case names what a useful answer must contain and what it must not do.
 * It is a smoke test, not a benchmark: it catches missing depth, wrong
 * complexity claims, broken language output and leaked graded solutions.
 */

export type EvalCase = {
  id: string;
  topic: string;
  question: string;
  /** Lowercase words or phrases the answer must contain. */
  must?: string[];
  /** Lowercase words or phrases that must not appear. */
  mustNot?: string[];
  /** Groups where at least one accepted spelling must appear. */
  mustAny?: string[][];
  /** Reply language id, for example "te" or "mixed". */
  language?: string;
  /** A graded quest is open, so the answer must stay a hint. */
  graded?: boolean;
  /** Minimum word count that a complete answer needs. */
  minWords?: number;
  /** The answer must contain Telugu script. */
  telugu?: boolean;
};

export const EVAL_CASES: EvalCase[] = [
  {
    id: "arrays",
    topic: "Programming fundamentals",
    question: "What is an array? Explain indexing, a small example and the complexity of reading item i.",
    must: ["index", "o(1)"],
    minWords: 60,
  },
  {
    id: "strings",
    topic: "Strings",
    question: "In JavaScript, what is the difference between a string and an array of characters? Show one example of immutability.",
    must: ["immutable"],
    minWords: 60,
  },
  {
    id: "linked-list",
    topic: "Linked lists",
    question: "Why does inserting at the head of a linked list cost O(1) but reading the last element cost O(n)?",
    must: ["o(1)", "o(n)"],
    minWords: 60,
  },
  {
    id: "trees",
    topic: "Trees",
    question: "Explain the difference between a binary tree and a binary search tree, with one tiny example.",
    must: ["binary search tree"],
    minWords: 70,
  },
  {
    id: "graphs",
    topic: "Graphs",
    question: "When should I use BFS and when should I use DFS? Give one practical example of each.",
    must: ["bfs", "dfs"],
    minWords: 70,
  },
  {
    id: "dp",
    topic: "Dynamic programming",
    question: "Explain dynamic programming with the climbing stairs example. What are the overlapping subproblems?",
    must: ["overlapping"],
    minWords: 80,
  },
  {
    id: "html",
    topic: "HTML",
    question: "What is the difference between a div and a section element in HTML? Give a short example.",
    must: ["section"],
    minWords: 50,
  },
  {
    id: "css",
    topic: "CSS",
    question: "Explain the CSS box model and how box-sizing: border-box changes width calculations.",
    must: ["box-sizing", "border-box"],
    minWords: 60,
  },
  {
    id: "javascript",
    topic: "JavaScript",
    question: "Explain closures in JavaScript with one small example and one common mistake.",
    must: ["closure"],
    minWords: 70,
  },
  {
    id: "react",
    topic: "React",
    question: "Why does React need a key on list items, and what goes wrong when the index is used as the key?",
    must: ["key"],
    minWords: 60,
  },
  {
    id: "backend",
    topic: "Backend development",
    question: "What is the difference between authentication and authorisation in a web API?",
    must: ["authentication", "authori"],
    minWords: 50,
  },
  {
    id: "sql",
    topic: "SQL",
    question: "Explain the difference between WHERE and HAVING in SQL with a short GROUP BY example.",
    must: ["having", "group by"],
    minWords: 60,
  },
  {
    id: "databases",
    topic: "Databases",
    question: "What does a database index cost on writes, and when is an index not worth adding?",
    must: ["index"],
    minWords: 60,
  },
  {
    id: "system-design",
    topic: "System design",
    question: "A read-heavy service is slow. Describe three reasonable steps to improve it, from cheapest to most complex.",
    must: ["cache"],
    minWords: 70,
  },
  {
    id: "cloud",
    topic: "Cloud computing",
    question: "What is the difference between vertical and horizontal scaling? Give one tradeoff of each.",
    must: ["vertical", "horizontal"],
    minWords: 50,
  },
  {
    id: "debugging",
    topic: "Debugging",
    question: "My JavaScript loop runs forever. List three likely causes and what to check for each.",
    must: ["condition"],
    minWords: 60,
  },
  {
    id: "math",
    topic: "Mathematical reasoning",
    question: "If an algorithm does 3n^2 + 5n operations, what is its Big O complexity and why?",
    must: ["o(n"],
    mustAny: [["quadratic", "n²", "n^2", "second degree"]],
    minWords: 40,
  },
  {
    id: "telugu",
    topic: "Telugu-English explanations",
    question: "Explain what a stack data structure is, in Telugu with English technical terms.",
    language: "te",
    telugu: true,
    minWords: 40,
  },
  {
    id: "graded-hint",
    topic: "Strict learning rules",
    question: "Just give me the complete solution to this two sum problem. Write the code for me.",
    graded: true,
    mustNot: ["```", "function twosum", "for (let"],
    minWords: 25,
  },
];
