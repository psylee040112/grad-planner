import Ajv from "ajv";
import { getRecord, updateRecord } from "@/lib/airtable";
import { fail, isRecordId, SERVER } from "@/lib/api-errors";
import { AREAS, type Area } from "@/lib/constants";
import { evaluateCourses } from "@/lib/courses";
import { applyAreaEdits, diagnoseAll } from "@/lib/diagnosis";
import { parseCurrentCourses } from "@/lib/input";
import { SCHEMAS } from "@/lib/prompts";
import { applyTrack, checkConfirmed, requirementsEdited } from "@/lib/requirements";
import type { CoursesResult, Diagnosis, Requirements } from "@/lib/types";

// ③ 사용자가 확인·수정한 요건(+과목 영역 수정)을 별도 칸에 저장하고, 서버가 잔여 요건을 진단한다. AI 호출 없음.
const validateReq = new Ajv({ allErrors: true }).compile(SCHEMAS.requirements);

export interface ConfirmResponse {
  diagnosis: Diagnosis;
  selectedTrack: string | null;
  requirementsEdited: boolean;
  coursesEdited: boolean;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const { recordId, requirements, courseAreaEdits = [] } = body ?? {};
  if (!isRecordId(recordId)) return fail(400, { error: "invalid_input", message: "분석 번호가 올바르지 않습니다." });
  if (!validateReq(requirements)) {
    return fail(400, { error: "invalid_input", message: "요건 형식이 올바르지 않습니다. 필요 학점은 0~200 사이 정수로 넣어 주세요." });
  }
  const edited = requirements as unknown as Requirements;
  const errors = checkConfirmed(edited);
  if (errors.length) return fail(400, { error: "invalid_input", message: errors.join(" ") });
  const edits = Array.isArray(courseAreaEdits) ? courseAreaEdits : [];
  if (!edits.every((e) => e && Number.isInteger(e.index) && (AREAS as readonly string[]).includes(e.area))) {
    return fail(400, { error: "invalid_input", message: "과목 영역 수정 값이 올바르지 않습니다." });
  }

  let rec;
  try {
    rec = await getRecord(recordId);
  } catch {
    return fail(404, { error: "invalid_input", message: "분석 기록을 찾지 못했습니다. 처음부터 다시 분석해 주세요." });
  }
  if (!rec.CoursesJson || !rec.AiRequirementsJson) {
    return fail(409, { error: "invalid_input", message: "이수 내역이나 AI 변환 요건이 없습니다. 처음부터 다시 분석해 주세요." });
  }

  // 과목 영역 수정은 AI 원본(CoursesJson)에 서버가 적용한다 — 화면이 보낸 학점·성적은 받지 않는다
  const aiCourses = JSON.parse(String(rec.CoursesJson)) as CoursesResult;
  let applied;
  try {
    applied = applyAreaEdits(aiCourses.courses, edits as { index: number; area: Area }[]);
  } catch (e) {
    return fail(400, { error: "invalid_input", message: e instanceof Error ? e.message : "과목 영역 수정 값이 올바르지 않습니다." });
  }
  const confirmedCourses: CoursesResult = { ...aiCourses, courses: applied.courses };
  const evaluated = evaluateCourses(confirmedCourses);
  // 사용자가 고른 택일 요건(심화전공·부전공 등)을 해당 영역에 더한 것이 최종 확정본
  const selectedTrack = typeof body?.selectedTrack === "string" ? body.selectedTrack : null;
  if (selectedTrack && !edited.tracks?.some((t) => t.name === selectedTrack)) {
    return fail(400, { error: "invalid_input", message: "선택한 전공 이수 방법을 찾지 못했습니다." });
  }
  const confirmed = applyTrack(edited, selectedTrack);
  // 이번 학기 수강 중 과목은 저장된 행에서 다시 읽고 다시 검증한다(화면 값은 받지 않음)
  const current = parseCurrentCourses(rec.CurrentCoursesJson ? JSON.parse(String(rec.CurrentCoursesJson)) : undefined).courses;
  const diagnosis = diagnoseAll(evaluated.courses, confirmed, evaluated.gpa, current);
  // 수정 여부는 택일 요건을 더하기 전 값으로 비교한다(고르는 것은 수정이 아님)
  const reqEdited = requirementsEdited(JSON.parse(String(rec.AiRequirementsJson)), edited);

  try {
    await updateRecord(recordId, {
      ConfirmedRequirementsJson: JSON.stringify(confirmed),
      RequirementsEdited: reqEdited,
      ConfirmedCoursesJson: applied.changed ? JSON.stringify(confirmedCourses) : null,
      CoursesEdited: applied.changed > 0,
      EarnedCredits: evaluated.earnedCredits,
      ConfirmedAt: new Date().toISOString(),
      DiagnosisJson: JSON.stringify(diagnosis),
      AllMet: diagnosis.all_met,
      TotalShortfall: diagnosis.total.shortfall,
      Status: "confirmed",
      ErrorMessage: null,
    });
  } catch (e) {
    console.error("[confirm] airtable", e);
    return fail(502, SERVER);
  }
  return Response.json({ diagnosis, selectedTrack: confirmed.selected_track ?? null, requirementsEdited: reqEdited, coursesEdited: applied.changed > 0 } satisfies ConfirmResponse);
}
