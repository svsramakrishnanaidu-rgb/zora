export type CurriculumPath = "foundation" | "dsa" | "fullstack" | "cloud" | "ai" | "engineering" | "master";

export type BandId =
  | "foundations"
  | "structures"
  | "algorithms"
  | "graphs-dp"
  | "advanced-dsa"
  | "frontend"
  | "backend"
  | "professional"
  | "cloud"
  | "ai"
  | "engineering"
  | "grandmaster";

export type Band = {
  id: BandId;
  name: string;
  from: number;
  to: number;
  path: CurriculumPath;
  summary: string;
};

export type Level = {
  level: number;
  title: string;
  band: BandId;
  path: CurriculumPath;
  topics: string[];
  prereqs: number[];
};

/** A fully written lesson. A level has one when its content is published. */
export type Lesson = {
  level: number;
  slug: string;
  title: string;
  path: CurriculumPath;
  language: string;
  intro: string;
  prereqs: string[];
  objectives: string[];
  beginner: string;
  technical: string;
  realWorld: string[];
  visualization: { kind: "bars" | "steps" | "grid" | "chain"; caption: string; frames: string[] };
  syntax: string;
  syntaxLanguage: string;
  principles: string[];
  dryRun: { step: string; state: string }[];
  timeComplexity: { value: string; note: string };
  spaceComplexity: { value: string; note: string };
  mistakes: string[];
  edgeCases: string[];
  debugging: { prompt: string; broken: string; fix: string; explain: string }[];
  mcq: { question: string; options: string[]; answer: number; explain: string }[];
  predict: { code: string; options: string[]; answer: number; explain: string }[];
  challenges: {
    difficulty: "easy" | "medium" | "hard" | "expert";
    title: string;
    prompt: string;
    starter: string;
    solution: string;
    tests: { input: string; expected: string }[];
  }[];
  implementation: { title: string; code: string; language: string; explain: string };
  miniProjects: { title: string; brief: string; done: string[] }[];
  interview: { question: string; answer: string }[];
  revision: string[];
  timedAssessment: { minutes: number; tasks: string[] };
  bossChallenge: { title: string; prompt: string; pass: string };
  mastery: { passMark: number; evidence: string[] };
  xp: number;
  next: number | null;
};
