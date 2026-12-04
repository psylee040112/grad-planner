// 화면·서버 공통 상수 (비밀값 없음). 문구 원본: docs/안내문구.md

export const SERVICE_NAME = "AI 졸업 설계 도우미";
export const AUTHOR_LINE = "심리학과 이범희";

export const DISCLAIMER =
  "이 진단과 수강 계획은 AI가 만든 참고용 초안입니다. 최종 졸업 판정은 반드시 소속 대학 학사 시스템에서 확인하세요.";

// 2026-12-01 사용자 요청으로 '다중전공' 추가: 부전공·복수전공·연계/연합전공·교직 과목은 일반선택이 아니라 별도 영역
export const AREAS = ["전공필수", "전공선택", "다중전공", "교양필수", "교양선택", "일반선택"] as const;
export type Area = (typeof AREAS)[number];

/** 화면 표시 이름 (값은 그대로 저장) */
export const AREA_LABEL: Record<Area, string> = {
  전공필수: "전공필수", 전공선택: "전공선택", 다중전공: "다중전공(부전공·복수전공·교직 등)", 교양필수: "교양필수", 교양선택: "교양선택", 일반선택: "일반선택",
};

export const LIMITS = {
  textMin: 2,
  textMax: 30,
  admissionYearMin: 2010,
  remainingMin: 1,
  remainingMax: 12, // 이번 학기 포함. 6년제(의과대학·약학대학, 학칙 제36조) 1학년과 초과학기 계획까지
  maxCreditsMin: 9,
  maxCreditsMax: 24,
  maxCreditsDefault: 19, // 부산대 교육과정 편성 및 운영규정 제26조①: 졸업학점 132 이하 단과대학 19학점
  currentCoursesMax: 12,
  currentCourseCreditsMax: 12,
  fileBytes: 4 * 1024 * 1024,
  requirementsTextMax: 20_000,
  statsMinGroup: 5,
} as const;

export const ACCEPTED_FILE_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;
export const ACCEPT_ATTR = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";
