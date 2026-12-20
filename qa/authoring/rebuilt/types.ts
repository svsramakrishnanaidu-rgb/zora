/**
 * Authoring contract for the rebuilt HTML / CSS / TypeScript / SQL curriculum.
 * Authoring modules live under qa/ and are never imported by the running app.
 * The build script turns them into public track data, private server grader
 * specs and QA reference solutions.
 */
export type Assertion = (string | number | boolean | string[] | number[] | undefined)[];

export type HtmlTaskAuth = {
  kind: "html";
  title: string;
  concept: string;
  objective: string;
  question: string;
  hint: string;
  reference: string;
  assertions: Assertion[]; // first 3 public, next 2 hidden
};

export type CssTaskAuth = {
  kind: "css";
  title: string;
  concept: string;
  objective: string;
  question: string;
  hint: string;
  markup: string;
  reference: string;
  assertions: Assertion[]; // first 3 public, next 2 hidden
};

export type TsCase = [unknown[], unknown];

export type TsTaskAuth = {
  kind: "ts";
  title: string;
  concept: string;
  objective: string;
  question: string;
  hint: string;
  signature: string;
  reference: string;
  exportName: string;
  cases: TsCase[];
  hidden: TsCase[];
  env?: "dom";
  fixture?: string;
  mustFail?: string[];
  mustPass?: string[];
};

export type SqlTaskAuth = {
  kind: "sql";
  title: string;
  concept: string;
  objective: string;
  question: string;
  hint: string;
  starter?: string;
  reference: string;
  mode?: "query" | "script";
  verify?: string;
  alias?: string;
};

export type SqlUnitAuth = {
  unit: number;
  title: string;
  focus: string;
  schema: string[];
  seed: (variant: number) => string[];
  tasks: SqlTaskAuth[];
};

export function hTask(
  title: string,
  concept: string,
  objective: string,
  question: string,
  hint: string,
  reference: string,
  assertions: Assertion[],
): HtmlTaskAuth {
  return { kind: "html", title, concept, objective, question, hint, reference, assertions };
}

export function cTask(
  title: string,
  concept: string,
  objective: string,
  question: string,
  hint: string,
  markup: string,
  reference: string,
  assertions: Assertion[],
): CssTaskAuth {
  return { kind: "css", title, concept, objective, question, hint, markup, reference, assertions };
}

export function tTask(
  title: string,
  concept: string,
  objective: string,
  question: string,
  hint: string,
  signature: string,
  reference: string,
  exportName: string,
  cases: TsCase[],
  hidden: TsCase[],
  extra: Partial<Pick<TsTaskAuth, "env" | "fixture" | "mustFail" | "mustPass">> = {},
): TsTaskAuth {
  return {
    kind: "ts",
    title,
    concept,
    objective,
    question,
    hint,
    signature,
    reference,
    exportName,
    cases,
    hidden,
    ...extra,
  };
}

export function sTask(
  title: string,
  concept: string,
  objective: string,
  question: string,
  hint: string,
  reference: string,
  extra: Partial<Pick<SqlTaskAuth, "starter" | "mode" | "verify" | "alias">> = {},
): SqlTaskAuth {
  return { kind: "sql", title, concept, objective, question, hint, reference, ...extra };
}
