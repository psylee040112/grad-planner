// 입력값 검증·정규화. 화면과 서버가 같은 규칙을 쓴다(비밀값 없음).
import { ACCEPTED_FILE_TYPES, LIMITS } from "./constants";

export type RequirementsMode = "file" | "text";

export interface BasicInput {
  school: string;
  major: string;
  admissionYear: string;
  remainingSemesters: string;
  maxCreditsPerSemester: string;
}

export interface AnalyzeInput extends BasicInput {
  transcript: File | null;
  requirementsMode: RequirementsMode;
  requirementsFile: File | null;
  requirementsText: string;
  statsConsent: boolean;
}

export type FieldErrors = Partial<Record<keyof AnalyzeInput, string>>;

const isInt = (v: string) => /^\d+$/.test(v.trim());

export function validateFile(file: File | null, label: "성적표" | "졸업요건"): string | undefined {
  if (!file) return label === "성적표" ? "성적표 파일을 올려 주세요." : "졸업요건 자료를 파일이나 텍스트로 넣어 주세요.";
  if (!(ACCEPTED_FILE_TYPES as readonly string[]).includes(file.type)) return "PDF·PNG·JPG 파일만 올릴 수 있습니다.";
  if (file.size > LIMITS.fileBytes) return "4MB 이하 파일만 올릴 수 있습니다.";
  return undefined;
}

/** 기본 정보 5개 검증 (서버 API도 같은 함수를 쓴다) */
export function validateBasic(v: BasicInput, currentYear: number): FieldErrors {
  const e: FieldErrors = {};
  const school = v.school.trim();
  const major = v.major.trim();
  if (school.length < LIMITS.textMin || school.length > LIMITS.textMax) e.school = "학교명을 2~30자로 입력해 주세요.";
  if (major.length < LIMITS.textMin || major.length > LIMITS.textMax) e.major = "학과를 2~30자로 입력해 주세요.";

  const year = Number(v.admissionYear);
  if (!isInt(v.admissionYear) || year < LIMITS.admissionYearMin || year > currentYear) e.admissionYear = "입학년도를 선택해 주세요.";

  const rem = Number(v.remainingSemesters);
  if (!isInt(v.remainingSemesters) || rem < LIMITS.remainingMin || rem > LIMITS.remainingMax)
    e.remainingSemesters = "1~8 사이의 정수로 입력해 주세요.";

  const max = Number(v.maxCreditsPerSemester);
  if (!isInt(v.maxCreditsPerSemester) || max < LIMITS.maxCreditsMin || max > LIMITS.maxCreditsMax)
    e.maxCreditsPerSemester = "9~24 사이의 정수로 입력해 주세요.";
  return e;
}

export function validateAnalyzeInput(v: AnalyzeInput, currentYear: number): FieldErrors {
  const e: FieldErrors = validateBasic(v, currentYear);
  const t = validateFile(v.transcript, "성적표");
  if (t) e.transcript = t;

  if (v.requirementsMode === "file") {
    const r = validateFile(v.requirementsFile, "졸업요건");
    if (r) e.requirementsFile = r;
  } else {
    const text = v.requirementsText.trim();
    if (!text) e.requirementsText = "졸업요건 자료를 파일이나 텍스트로 넣어 주세요.";
    else if (text.length > LIMITS.requirementsTextMax) e.requirementsText = "텍스트는 20,000자 이하로 넣어 주세요.";
  }
  return e;
}

/** 통계에서 같은 학교가 갈라지지 않게: 공백 제거, "○○대" → "○○대학교" */
export function normalizeSchool(raw: string): string {
  const s = raw.normalize("NFC").replace(/\s+/g, "");
  return s.endsWith("대") ? `${s}학교` : s;
}

export function normalizeMajor(raw: string): string {
  return raw.normalize("NFC").replace(/\s+/g, "");
}
