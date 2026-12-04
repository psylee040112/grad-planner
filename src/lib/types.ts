// 데이터 형식 — 원본: docs/요건데이터형식.md
import type { Area } from "./constants";
export type { Area };

export const GRADES = ["A+", "A0", "A-", "B+", "B0", "B-", "C+", "C0", "C-", "D+", "D0", "D-", "F", "P", "NP", "U", ""] as const;
export type Grade = (typeof GRADES)[number];

export interface Course { name: string; credits: number; raw_category: string; area: Area; grade: Grade; term: string }
export interface CoursesResult { courses: Course[]; printed_gpa: number | null; gpa_scale: 4.5 | 4.3 | 4.0 | null; printed_total_credits: number | null; declared_track?: string }

export type CourseStatus = "반영" | "제외(재수강 이전)" | "제외(F)" | "제외(NP)" | "평점 제외(P)" | "제외(판독 불가)";
export interface EvaluatedCourse extends Course { status: CourseStatus }

export interface TranscriptSummary {
  courses: EvaluatedCourse[];
  earnedCredits: number;
  gpa: number | null;
  gpaScale: 4.5 | 4.3 | 4.0;
  gpaSource: "printed" | "computed";
  warnings: string[];
  /** 성적표에서 확인한 다중전공 종류(예: "부전공"). 머리 표시 우선, 없으면 과목 이수 구분으로 추정. 없으면 null */
  detectedTrack: string | null;
}

export interface Component { label: string; credits: number }
export interface AreaRequirement { area: Area; required_credits: number; required_courses: string[]; evidence: string; components: Component[] }
/** 택일 요건 (심화전공·복수전공·부전공·교직 등). area = 그 과목이 들어가는 영역 */
export interface Track { name: string; credits: number; area: Area }
export interface Requirements {
  total_credits: number | null; total_evidence: string; areas: AreaRequirement[]; notes: string;
  tracks?: Track[];
  /** 졸업 최저 평점평균 (예: 2.0). 없으면 null */
  min_gpa?: number | null;
  /** 사용자가 ③에서 고른 택일 요건 이름 (확정본에만) */
  selected_track?: string | null;
}

/** 이번 학기 수강 중인 과목 (사용자 입력, 성적표에는 아직 없음) — 진단에서 '이수 예정'으로 따로 센다 */
export interface CurrentCourse { name: string; credits: number; area: Area }

export interface ComponentDiagnosis { label: string; required: number; earned: number; shortfall: number }
export interface AreaDiagnosis {
  area: Area; required: number; earned: number; shortfall: number; missing_courses: string[]; met: boolean;
  /** 영역이 자료의 여러 구분을 합친 것일 때 구분별 필요·이수 (예: 전공기초 6/6 · 전공필수 6/6) */
  components?: ComponentDiagnosis[];
}
export interface Diagnosis {
  areas: AreaDiagnosis[];
  total: { required: number | null; earned: number; shortfall: number; met: boolean };
  free_shortfall: number;
  all_met: boolean;
  warnings: string[];
  /** 졸업 최저 평점 확인 (요건에 min_gpa가 있을 때만) */
  gpa?: { value: number | null; min: number; met: boolean };
  /** 이번 학기 수강 중 과목을 입력했을 때만: 그 과목을 모두 이수했다고 보고 다시 계산한 진단 (평점은 그대로) */
  with_current?: { courses: CurrentCourse[]; credits: number; diagnosis: Diagnosis };
}

export interface PlanItem { area: Area; credits: number; suggested_courses: string[] }
export interface PlanSemester {
  index: number; items: PlanItem[]; total_credits: number; note: string;
  /** 서버가 채운 이번 학기: entered = 수강 중 과목으로 고정, missing = 수강 중 과목 미입력 (AI 계획 대상 아님) */
  current?: "entered" | "missing";
}
export interface Plan { semesters: PlanSemester[]; summary: string }

/** API 오류 응답 공통 형식 */
export type ApiErrorCode = "invalid_input" | "busy" | "format" | "no_courses" | "no_requirements" | "server";
export interface ApiError { error: ApiErrorCode; message: string; fields?: Record<string, string> }
