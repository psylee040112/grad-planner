// 화면·서버 공통 상수 (비밀값 없음). 문구 원본: docs/안내문구.md

export const SERVICE_NAME = "AI 졸업 설계 도우미";
export const AUTHOR_LINE = "심리학과 이범희";

export const DISCLAIMER =
  "이 진단과 수강 계획은 AI가 만든 참고용 초안입니다. 최종 졸업 판정은 반드시 소속 대학 학사 시스템에서 확인하세요.";

export const AREAS = ["전공필수", "전공선택", "교양필수", "교양선택", "일반선택"] as const;
export type Area = (typeof AREAS)[number];

export const LIMITS = {
  textMin: 2,
  textMax: 30,
  admissionYearMin: 2010,
  remainingMin: 1,
  remainingMax: 8,
  maxCreditsMin: 9,
  maxCreditsMax: 24,
  maxCreditsDefault: 18,
  fileBytes: 4 * 1024 * 1024,
  requirementsTextMax: 20_000,
  statsMinGroup: 5,
} as const;

export const ACCEPTED_FILE_TYPES = ["application/pdf", "image/png", "image/jpeg"] as const;
export const ACCEPT_ATTR = ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg";
