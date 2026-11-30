import "server-only";
import fs from "node:fs";
import path from "node:path";
import coursesSchema from "../../prompts/schemas/courses.schema.json";
import requirementsSchema from "../../prompts/schemas/requirements.schema.json";
import planSchema from "../../prompts/schemas/plan.schema.json";

// 지시문 원본: prompts/*.md (배포 포함은 next.config.ts의 outputFileTracingIncludes)
const FILES = {
  courses: "01-extract-courses.md",
  requirements: "02-convert-requirements.md",
  plan: "03-plan-semesters.md",
} as const;
export const SCHEMAS = { courses: coursesSchema, requirements: requirementsSchema, plan: planSchema } as const;

export function loadPrompt(kind: keyof typeof FILES, vars: Record<string, string> = {}): string {
  const raw = fs.readFileSync(path.join(process.cwd(), "prompts", FILES[kind]), "utf8");
  let text = raw.replace(/<!--[\s\S]*?-->\s*/, "");
  for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{{${k}}}`, v);
  return text;
}
