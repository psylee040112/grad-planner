// 입력값 검증·정규화. 화면과 서버가 같은 규칙을 쓴다(비밀값 없음).
import { ACCEPTED_FILE_TYPES, AREAS, LIMITS, type Area } from "./constants";
import { CUSTOM, UNIVERSITIES, collegesOf, isListedMajor } from "./departments";

export type RequirementsMode = "file" | "text";

export interface BasicInput {
  /** 대학교 (목록 값, 지금은 부산대학교만) */
  school: string;
  /** 단과대학 (목록 값) */
  college: string;
  /** 학과(부) 목록 값, 또는 '기타(직접 입력)'이면 CUSTOM */
  major: string;
  /** '기타(직접 입력)'일 때 입력한 학과명 */
  majorCustom: string;
  admissionYear: string;
  remainingSemesters: string;
  maxCreditsPerSemester: string;
}

/** 이번 학기 수강 중인 과목 입력 행 (화면 값 그대로, 문자열) */
export interface CurrentCourseRow { name: string; credits: string; area: Area | "" }

export interface AnalyzeInput extends BasicInput {
  transcript: File | null;
  /** 선택 입력. 비워 두면 수강 계획의 이번 학기를 '수강 중 과목 미입력'으로 둔다 */
  currentCourses: CurrentCourseRow[];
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
  if (!UNIVERSITIES.includes(v.school)) e.school = "대학교를 골라 주세요.";
  if (!collegesOf(v.school).includes(v.college)) e.college = "단과대학을 골라 주세요.";
  if (v.major === CUSTOM) {
    const m = v.majorCustom.trim();
    if (m.length < LIMITS.textMin || m.length > LIMITS.textMax) e.majorCustom = "학과명을 2~30자로 입력해 주세요.";
  } else if (!v.college || !isListedMajor(v.school, v.college, v.major)) {
    e.major = "학과(부)를 골라 주세요.";
  }

  const year = Number(v.admissionYear);
  if (!isInt(v.admissionYear) || year < LIMITS.admissionYearMin || year > currentYear) e.admissionYear = "입학년도를 선택해 주세요.";

  const rem = Number(v.remainingSemesters);
  if (!isInt(v.remainingSemesters) || rem < LIMITS.remainingMin || rem > LIMITS.remainingMax)
    e.remainingSemesters = `${LIMITS.remainingMin}~${LIMITS.remainingMax} 사이의 정수로 입력해 주세요.`;

  const max = Number(v.maxCreditsPerSemester);
  if (!isInt(v.maxCreditsPerSemester) || max < LIMITS.maxCreditsMin || max > LIMITS.maxCreditsMax)
    e.maxCreditsPerSemester = "9~24 사이의 정수로 입력해 주세요.";
  return e;
}

/**
 * 이번 학기 수강 중 과목 검증·정리 (화면·서버 공통). 완전히 빈 행은 버린다.
 * 학점은 0.5 단위 0.5~12, 합계는 24 이하, 과목은 12개 이하.
 */
export function parseCurrentCourses(rows: unknown): { courses: { name: string; credits: number; area: Area }[]; error?: string } {
  if (rows === undefined || rows === null || rows === "") return { courses: [] };
  if (!Array.isArray(rows)) return { courses: [], error: "이번 학기 수강 과목 형식이 올바르지 않습니다." };
  const filled = rows.filter((r) => r && (String(r.name ?? "").trim() || String(r.credits ?? "").trim() || r.area));
  if (filled.length > LIMITS.currentCoursesMax) return { courses: [], error: `이번 학기 과목은 ${LIMITS.currentCoursesMax}개까지 넣을 수 있습니다.` };
  const courses: { name: string; credits: number; area: Area }[] = [];
  for (const [i, r] of filled.entries()) {
    const name = String(r.name ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
    const credits = Number(String(r.credits ?? "").trim());
    const at = `이번 학기 ${i + 1}번째 과목`;
    if (name.length < 1 || name.length > 40) return { courses: [], error: `${at}: 과목명을 1~40자로 넣어 주세요.` };
    if (!String(r.credits ?? "").trim() || !Number.isFinite(credits) || credits <= 0 || credits > LIMITS.currentCourseCreditsMax || !Number.isInteger(credits * 2))
      return { courses: [], error: `${at}: 학점을 0.5~${LIMITS.currentCourseCreditsMax} 사이(0.5 단위)로 넣어 주세요.` };
    if (!(AREAS as readonly string[]).includes(r.area)) return { courses: [], error: `${at}: 영역을 골라 주세요.` };
    courses.push({ name, credits, area: r.area as Area });
  }
  const total = courses.reduce((s, c) => s + c.credits, 0);
  if (total > LIMITS.maxCreditsMax) return { courses: [], error: `이번 학기 과목 학점 합(${total})이 ${LIMITS.maxCreditsMax}학점을 넘습니다.` };
  return { courses };
}

export function validateAnalyzeInput(v: AnalyzeInput, currentYear: number): FieldErrors {
  const e: FieldErrors = validateBasic(v, currentYear);
  const cc = parseCurrentCourses(v.currentCourses);
  if (cc.error) e.currentCourses = cc.error;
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

/** 학과 저장 값: 목록 값은 그대로, 기타 직접 입력은 공백 정리 */
export function resolveMajor(v: BasicInput): { major: string; custom: boolean } {
  return v.major === CUSTOM ? { major: v.majorCustom.normalize("NFC").replace(/\s+/g, " ").trim(), custom: true } : { major: v.major, custom: false };
}
