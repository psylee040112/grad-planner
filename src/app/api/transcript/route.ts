import { randomBytes } from "node:crypto";
import { createRecord } from "@/lib/airtable";
import { evaluateCourses } from "@/lib/courses";
import { env } from "@/lib/env";
import { GeminiError, generateJson } from "@/lib/gemini";
import { parseCurrentCourses, resolveMajor, validateBasic, validateFile, type BasicInput } from "@/lib/input";
import { loadPrompt, SCHEMAS } from "@/lib/prompts";
import { fail } from "@/lib/api-errors";
import type { CoursesResult, TranscriptSummary } from "@/lib/types";

// ① 성적표 → 이수 내역 추출 → 서버 판정 → Airtable 새 행.
// 성적표 파일은 메모리에서만 쓰고 어디에도 저장하지 않는다. 자동 재시도 없음(과부하 때 대안 모델 1회는 lib/gemini.ts).
export const maxDuration = 90;

export interface TranscriptResponse extends TranscriptSummary {
  recordId: string;
  analysisId: string;
}


export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, { error: "invalid_input", message: "요청 형식이 올바르지 않습니다." });
  }
  const str = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : "");
  const basic: BasicInput = {
    school: str("school"),
    college: str("college"),
    major: str("major"),
    majorCustom: str("majorCustom"),
    admissionYear: str("admissionYear"),
    remainingSemesters: str("remainingSemesters"),
    maxCreditsPerSemester: str("maxCreditsPerSemester"),
  };
  const file = form.get("transcript");
  const transcript = file instanceof File ? file : null;
  const errors: Record<string, string> = { ...validateBasic(basic, new Date().getFullYear()) } as Record<string, string>;
  const fileError = validateFile(transcript, "성적표");
  if (fileError) errors.transcript = fileError;
  // 이번 학기 수강 중 과목 (선택). 성적표에 없으므로 이수 학점·평점·통계에는 넣지 않고 별도 칸에만 저장
  let currentRaw: unknown = undefined;
  try {
    currentRaw = str("currentCourses") ? JSON.parse(str("currentCourses")) : undefined;
  } catch {
    currentRaw = "invalid";
  }
  const current = parseCurrentCourses(currentRaw);
  if (current.error) errors.currentCourses = current.error;
  if (Object.keys(errors).length) {
    return fail(400, { error: "invalid_input", message: "입력값을 확인해 주세요.", fields: errors });
  }

  // Gemini ① 이수 내역 추출
  let extracted: CoursesResult;
  try {
    const data = Buffer.from(await transcript!.arrayBuffer());
    extracted = await generateJson<CoursesResult>({
      prompt: loadPrompt("courses"),
      schema: SCHEMAS.courses,
      file: { mimeType: transcript!.type, data },
    });
  } catch (e) {
    if (e instanceof GeminiError) {
      console.error("[transcript] gemini", e.kind, e.message);
      if (e.kind === "busy") return fail(503, { error: "busy", message: "지금 이용자가 많아 처리할 수 없습니다. 몇 분 뒤 다시 시도해 주세요." });
      if (e.kind === "format")
        return fail(502, { error: "format", message: "AI가 결과를 정해진 형식으로 만들지 못했습니다. 다시 시도하거나 더 선명한 파일을 올려 주세요." });
    } else console.error("[transcript]", e);
    return fail(502, { error: "server", message: "처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요." });
  }
  if (extracted.courses.length === 0) {
    return fail(422, { error: "no_courses", message: "성적표에서 과목을 찾지 못했습니다. 성적표 파일이 맞는지, 글자가 선명한지 확인해 주세요." });
  }

  // 서버 판정 (재수강·F·NP·P, 이수 학점, 평점)
  const summary = evaluateCourses(extracted);
  const analysisId = `A-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`;

  let recordId: string;
  try {
    recordId = await createRecord({
      AnalysisId: analysisId,
      School: basic.school,
      College: basic.college,
      Major: resolveMajor(basic).major,
      MajorCustom: resolveMajor(basic).custom,
      AdmissionYear: Number(basic.admissionYear),
      RemainingSemesters: Number(basic.remainingSemesters),
      MaxCreditsPerSemester: Number(basic.maxCreditsPerSemester),
      StatsConsent: form.get("statsConsent") === "true",
      CoursesJson: JSON.stringify(extracted),
      CourseCount: extracted.courses.length,
      CurrentCoursesJson: current.courses.length ? JSON.stringify(current.courses) : null,
      EarnedCredits: summary.earnedCredits,
      Gpa: summary.gpa,
      GpaScale: summary.gpaScale.toFixed(1),
      GpaSource: summary.gpaSource,
      Status: "extracted",
      ModelName: env("GEMINI_MODEL"),
    });
  } catch (e) {
    console.error("[transcript] airtable", e);
    return fail(502, { error: "server", message: "결과를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요." });
  }

  const body: TranscriptResponse = { recordId, analysisId, ...summary };
  return Response.json(body);
}
