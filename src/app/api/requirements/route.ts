import { getRecord, updateRecord } from "@/lib/airtable";
import { fail, geminiFailure, isRecordId, SERVER } from "@/lib/api-errors";
import { LIMITS } from "@/lib/constants";
import { generateJson } from "@/lib/gemini";
import { validateFile } from "@/lib/input";
import { loadPrompt, SCHEMAS } from "@/lib/prompts";
import { checkTotals, cleanNotes, fixComponentSums, mergeDuplicateAreas, verifyTracks } from "@/lib/requirements";
import type { Requirements } from "@/lib/types";

// ③ 졸업요건 안내 자료(파일 또는 텍스트) → AI 변환본 → AiRequirementsJson. 원문은 저장하지 않는다. 자동 재시도 없음(과부하 때 대안 모델 1회는 lib/gemini.ts).
export const maxDuration = 90;

export interface RequirementsResponse {
  requirements: Requirements;
  warnings: string[];
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail(400, { error: "invalid_input", message: "요청 형식이 올바르지 않습니다." });
  }
  const recordId = form.get("recordId");
  if (!isRecordId(recordId)) return fail(400, { error: "invalid_input", message: "분석 번호가 올바르지 않습니다. 처음부터 다시 분석해 주세요." });

  const mode = form.get("mode") === "file" ? "file" : "text";
  const file = form.get("file");
  const text = typeof form.get("text") === "string" ? (form.get("text") as string).trim() : "";
  if (mode === "file") {
    const err = validateFile(file instanceof File ? file : null, "졸업요건");
    if (err) return fail(400, { error: "invalid_input", message: err, fields: { requirementsFile: err } });
  } else if (!text || text.length > LIMITS.requirementsTextMax) {
    const message = text ? "텍스트는 20,000자 이하로 넣어 주세요." : "졸업요건 자료를 파일이나 텍스트로 넣어 주세요.";
    return fail(400, { error: "invalid_input", message, fields: { requirementsText: message } });
  }

  // 학교·학과·입학년도는 화면 값이 아니라 저장된 행에서 읽는다
  let rec;
  try {
    rec = await getRecord(recordId);
  } catch (e) {
    console.error("[requirements] airtable", e);
    return fail(404, { error: "invalid_input", message: "분석 기록을 찾지 못했습니다. 처음부터 다시 분석해 주세요." });
  }

  let ai: Requirements;
  try {
    ai = await generateJson<Requirements>({
      prompt: loadPrompt("requirements", {
        School: String(rec.School ?? ""),
        Major: String(rec.Major ?? ""),
        AdmissionYear: String(rec.AdmissionYear ?? ""),
        RequirementsText: mode === "file" ? "(첨부 파일 참고)" : text,
      }),
      schema: SCHEMAS.requirements,
      file: mode === "file" ? { mimeType: (file as File).type, data: Buffer.from(await (file as File).arrayBuffer()) } : undefined,
    });
  } catch (e) {
    return geminiFailure(e, "requirements", recordId);
  }

  const merged = mergeDuplicateAreas(ai);
  // 택일 요건은 학점 근거 문장이 있어야 남긴다 (텍스트 자료는 원문 대조까지)
  const verified = verifyTracks(merged.requirements, mode === "text" ? text : undefined);
  const summed = fixComponentSums(verified.requirements);
  const requirements = { ...summed.requirements, notes: cleanNotes(summed.requirements.notes ?? "") };
  const warnings = [...merged.warnings, ...summed.warnings, ...verified.warnings];
  const totalsWarning = checkTotals(requirements);
  if (totalsWarning) warnings.push(totalsWarning);
  if (requirements.areas.length === 0 && requirements.total_credits === null) {
    await updateRecord(recordId, { Status: "error", ErrorMessage: "[requirements] 요건 0건" }).catch(() => {});
    return fail(422, { error: "no_requirements", message: "안내 자료에서 졸업요건을 찾지 못했습니다. 졸업요건이 적힌 부분을 텍스트로 붙여 넣어 보세요." });
  }

  try {
    // AI 원본 그대로 저장(병합 전). 병합 결과는 화면 초기값으로만 쓰고, 사용자가 확정하면 Confirmed 칸에 들어간다
    await updateRecord(recordId, { AiRequirementsJson: JSON.stringify(ai), RequirementsSource: mode, Status: "converted", ErrorMessage: null });
  } catch (e) {
    console.error("[requirements] airtable", e);
    return fail(502, SERVER);
  }
  return Response.json({ requirements, warnings } satisfies RequirementsResponse);
}
