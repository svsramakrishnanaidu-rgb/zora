import type { V2State } from "@/packages/curriculum/v2/engine";

export type Path = "dsa" | "fullstack";
export type Lang = "en" | "te" | "hi";
export type CodeLang = "javascript" | "html" | "css" | "python" | "sql" | "typescript" | "java" | "cpp";

export type JsTest = {
  args: unknown[];
  expected: unknown;
  hidden?: boolean;
  label?: string;
};

export type HtmlCheck = {
  selector: string;
  text?: string;
  texts?: string[];
  count?: number;
  attr?: [string, string];
  absent?: boolean;
};

export type CssCheck = {
  selector: string;
  prop: string;
  accept: string[];
  note?: string;
};

export type Localized = {
  en: string;
  te?: string;
  hi?: string;
};

type QuestBase = {
  id: string;
  code: string;
  path: Path;
  world: number;
  index: number;
  title: Localized;
  goal: Localized;
  concept: Localized;
  hint: Localized;
  xp: number;
  boss?: boolean;
  lang: CodeLang;
  starter: string;
  previewHtml?: string;
};

export type CodeQuest = QuestBase & {
  kind: "code";
  entry: string;
  tests: JsTest[];
  signature?: string;
};

export type ConsoleQuest = QuestBase & {
  kind: "console";
  expectedOutput: string;
};

export type MarkupQuest = QuestBase & {
  kind: "markup";
  checks: HtmlCheck[];
};

export type StyleQuest = QuestBase & {
  kind: "style";
  checks: CssCheck[];
};

export type Quest = CodeQuest | ConsoleQuest | MarkupQuest | StyleQuest;

export type World = {
  id: number;
  path: Path;
  name: string;
  tagline: Localized;
  boss: string;
  accent: string;
  quests: string[];
};

export type Win = {
  at: string;
  xp: number;
  attempts: number;
  hints: number;
  independent: boolean;
};

export type Settings = {
  lang: Lang;
  theme?: "dark" | "light" | "amoled" | "contrast";
  reducedMotion: boolean;
  highContrast: boolean;
  editorFontSize: number;
  gradeLanguage: CodeLang;
};

export type LearningMode = "dsa" | "fullstack" | "ultimate";

export type Onboarding = {
  done: boolean;
  goal: "dsa" | "fullstack" | "both";
  mode: LearningMode;
  language: CodeLang;
  developerClass: "explorer" | "builder" | "architect";
  assessment: { score: number; total: number; at: string };
  startedAt: string;
};

export type MistakeKind =
  | "syntax"
  | "runtime"
  | "logic"
  | "boundary"
  | "recursion"
  | "algorithm"
  | "sql"
  | "api"
  | "frontend"
  | "unknown";

export type Mistake = {
  id: string;
  at: string;
  questId: string;
  kind: MistakeKind;
  detail: string;
  resolved: boolean;
};

export type Review = {
  questId: string;
  step: number;
  dueAt: string;
  ease: number;
  history: { at: string; ok: boolean }[];
};

export type DayPlan = { objective: string; targetWins: number; done: boolean };

export type FocusSession = { at: string; minutes: number; note?: string };

export type Note = { id: string; title: string; body: string; at: string };

export type Flashcard = { id: string; front: string; back: string; at: string; box: number; dueAt: string };

export type LearnerPrefs = {
  recommendations: boolean;
  persistHistory: boolean;
  voice: boolean;
  analytics: boolean;
};

export type AvatarConfig = {
  skin: number;
  hair: number;
  hairColor: number;
  eyes: number;
  outfit: number;
  accessory: number;
  aura: number;
};

export type RpgState = {
  avatar: AvatarConfig;
  title: string | null;
  playerClass: string | null;
  cosmetics: string[];
  equipped: string[];
  boss: Record<string, number>;
  story: { seen: number[]; skipped: boolean };
  arena: { survivalBest: number; timeAttackBest: number; reverseBest: number };
  companion: string | null;
  serverXp: number;
  claimed: string[];
};

export type Progress = {
  version: 1;
  name: string;
  path: Path | "dual" | null;
  onboarding: Onboarding;
  createdAt: string;
  wins: Record<string, Win>;
  drafts: Record<string, string>;
  reflections: Record<string, string>;
  attempts: Record<string, number>;
  hints: Record<string, number>;
  timeSpentSec: number;
  streakCount: number;
  streakDay: string | null;
  achievements: string[];
  /** Levels studied as a lesson, keyed by level number. ISO date as value. */
  lessonsDone: Record<string, string>;
  /** Levels completed after the required tests and quiz passed. */
  lessonsCompleted?: Record<string, LessonCompletion>;
  mistakes: Mistake[];
  reviews: Record<string, Review>;
  plans: Record<string, DayPlan>;
  focus: FocusSession[];
  notes: Note[];
  flashcards: Flashcard[];
  prefs: LearnerPrefs;
  rpg: RpgState;
  settings: Settings;
  aiConsent: boolean;
  /** New curriculum progress (2,000 exercises). Legacy categories above are untouched. */
  v2: V2State;
};

export type LessonCompletion = {
  at: string;
  testsPassed: number;
  testsTotal: number;
  quizCorrect: boolean;
  firstTry: boolean;
  mastered: boolean;
};

export type TestResult = {
  index: number;
  hidden: boolean;
  label: string;
  input: string;
  expected: string;
  actual: string;
  pass: boolean;
};
