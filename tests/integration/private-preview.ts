import { runSqlRebuiltPreview, runTsRebuiltPreview } from "@/services/execution/rebuilt/grader";

export async function previewPrivateTs(id: string, code: string, input?: string) {
  const result = await runTsRebuiltPreview(id, code, input);
  if (!result) throw new Error("Missing local TS preview for " + id);
  return result;
}

export async function previewPrivateSql(id: string, code: string) {
  if (process.env.SQL_GRADING_DATABASE_URL) throw new Error("Private SQL previews require local PGlite");
  const result = await runSqlRebuiltPreview(id, code);
  if (!result) throw new Error("Missing local SQL preview for " + id);
  return result;
}
