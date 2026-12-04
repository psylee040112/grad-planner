import { getRecord, updateRecord } from "@/lib/airtable";
import { fail, geminiFailure, isRecordId, SERVER } from "@/lib/api-errors";
import { generateJson } from "@/lib/gemini";
import { checkPlan, futureSemesters, planPromptVars, targetDiagnosis, type PlanCheck, type PlanContext } from "@/lib/plan";
import { parseCurrentCourses } from "@/lib/input";
import { loadPrompt, SCHEMAS } from "@/lib/prompts";
import type { Diagnosis, Plan } from "@/lib/types";

// ④ 서버 진단 → Gemini 수강 계획 초안 → 서버 검증 → AiPlanJson·PlanValid. 자동 재시도·자동 재생성 없음.
export const maxDuration = 90;

export interface PlanResponse {
  plan: Plan;
  check: PlanCheck;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const recordId = body?.recordId;
  if (!isRecordId(recordId)) return fail(400, { error: "invalid_input", message: "분석 번호가 올바르지 않습니다." });

  let rec;
  try {
    rec = await getRecord(recordId);
  } catch {
    return fail(404, { error: "invalid_input", message: "분석 기록을 찾지 못했습니다. 처음부터 다시 분석해 주세요." });
  }
  if (!rec.DiagnosisJson) return fail(409, { error: "invalid_input", message: "먼저 졸업요건을 확정해 주세요." });

  // 숫자는 화면이 아니라 저장된 행에서 읽는다
  const ctx: PlanContext = {
    remainingSemesters: Number(rec.RemainingSemesters),
    maxCreditsPerSemester: Number(rec.MaxCreditsPerSemester),
    diagnosis: JSON.parse(String(rec.DiagnosisJson)) as Diagnosis,
    current: parseCurrentCourses(rec.CurrentCoursesJson ? JSON.parse(String(rec.CurrentCoursesJson)) : undefined).courses,
  };
  if (ctx.diagnosis.all_met) return fail(409, { error: "invalid_input", message: "모든 요건을 충족해 수강 계획이 필요하지 않습니다." });
  if (targetDiagnosis(ctx).all_met) return fail(409, { error: "invalid_input", message: "이번 학기 수강 중인 과목을 모두 이수하면 요건을 충족해 수강 계획이 필요하지 않습니다." });

  // 이번 학기는 이미 수강 중이라 계획에 넣지 않는다. 다음 학기가 없으면 계획을 만들지 않는다
  if (futureSemesters(ctx) === 0) return fail(409, { error: "invalid_input", message: "남은 학기가 이번 학기뿐이라 다음 학기 수강 계획을 만들지 않습니다." });

  let plan: Plan;
  try {
    plan = await generateJson<Plan>({ prompt: loadPrompt("plan", planPromptVars(ctx)), schema: SCHEMAS.plan });
  } catch (e) {
    return geminiFailure(e, "plan", recordId);
  }

  const check = checkPlan(plan, ctx);
  try {
    await updateRecord(recordId, { AiPlanJson: JSON.stringify(plan), PlanValid: check.valid, Status: "planned", ErrorMessage: null });
  } catch (e) {
    console.error("[plan] airtable", e);
    return fail(502, SERVER);
  }
  return Response.json({ plan, check } satisfies PlanResponse);
}
