// 이수 내역 판정 (서버 계산, AI 관여 없음) — 규칙: docs/요건데이터형식.md §2·§3
import type { Course, CourseStatus, CoursesResult, EvaluatedCourse, TranscriptSummary } from "./types";

const POINTS_45: Record<string, number> = {
  "A+": 4.5, A0: 4.0, "A-": 3.7, "B+": 3.5, B0: 3.0, "B-": 2.7, "C+": 2.5, C0: 2.0, "C-": 1.7, "D+": 1.5, D0: 1.0, "D-": 0.7, F: 0,
};
const ROMAN: Record<string, string> = { Ⅰ: "1", Ⅱ: "2", Ⅲ: "3", Ⅳ: "4", Ⅴ: "5", I: "1", II: "2", III: "3", IV: "4", V: "5" };
const TERM_ORDER: Record<string, number> = { "1": 1, 여름: 2, "2": 3, 겨울: 4 };

/**
 * 재수강 묶음용 과목명 정규화. 서로 다른 과목이 합쳐지지 않는 것이 가장 중요하다.
 * - 로마숫자 Ⅰ·(I)·(II) → 숫자: "심리학(I)"과 "심리학(II)"는 다른 과목으로 남는다
 * - 강의 언어 표시 [E]·[C] 등 제거
 * - 두 자리 이상 숫자 괄호(분반, 예: (01))와 영문 설명 괄호 제거
 * - "(테니스)" 같은 한글 괄호는 유지
 */
export function normalizeCourseName(name: string): string {
  return name
    .replace(/[ⅠⅡⅢⅣⅤ]/g, (c) => ROMAN[c]) // NFKC보다 먼저: NFKC는 Ⅱ를 "II"로 바꾼다
    .normalize("NFKC")
    .replace(/\[[A-Z]\]/g, "")
    .replace(/\(\s*(III|II|IV|I|V)\s*\)/g, (_, r: string) => ROMAN[r])
    .replace(/\(\s*\d{2,}\s*\)/g, "")
    .replace(/\(\s*[A-Za-z][A-Za-z\s\-.]+\)/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

/** 정렬 키. 형식이 다르면 null → 성적표 순서를 따른다 */
function termKey(term: string): number | null {
  const m = /^(\d{4})-(1|2|여름|겨울)$/.exec(term.trim());
  return m ? Number(m[1]) * 10 + TERM_ORDER[m[2]] : null;
}

export function evaluateCourses(result: CoursesResult): TranscriptSummary {
  const warnings: string[] = [];
  const courses = result.courses;

  // 같은 과목 묶기 → 가장 늦은 학기(같거나 학기 불명이면 성적표상 뒤쪽)를 반영
  const groups = new Map<string, number[]>();
  courses.forEach((c, i) => {
    const k = normalizeCourseName(c.name);
    groups.set(k, [...(groups.get(k) ?? []), i]);
  });
  const latest = new Set<number>();
  for (const idx of groups.values()) {
    let best = idx[0];
    for (const i of idx.slice(1)) {
      const a = termKey(courses[best].term);
      const b = termKey(courses[i].term);
      if (a === null || b === null || b >= a) best = i;
    }
    latest.add(best);
    // 최초 수강 + 재이수 3회(예: 부산대 학칙 제60조)까지는 정상으로 본다
    if (idx.length > 4) warnings.push(`'${courses[idx[0]].name}'이(가) ${idx.length}회 나옵니다. 성적표를 확인해 주세요.`);
  }

  const evaluated: EvaluatedCourse[] = courses.map((c, i) => ({ ...c, status: statusOf(c, latest.has(i)) }));
  for (const c of evaluated) if (c.status === "제외(판독 불가)") warnings.push(`'${c.name}'의 성적을 읽지 못했습니다.`);

  const earnedCredits = round1(sum(evaluated.filter(isPassed).map((c) => c.credits)));

  const gpaScale = result.gpa_scale ?? 4.5;
  let gpa: number | null;
  let gpaSource: "printed" | "computed";
  if (result.printed_gpa !== null) {
    gpa = result.printed_gpa;
    gpaSource = "printed";
  } else {
    const rows = evaluated.filter((c, i) => latest.has(i) && c.grade in POINTS_45);
    const cr = sum(rows.map((c) => c.credits));
    gpa = cr ? round2((sum(rows.map((c) => POINTS_45[c.grade] * c.credits)) / cr) * (gpaScale / 4.5)) : null;
    gpaSource = "computed";
  }

  if (result.printed_total_credits !== null && Math.abs(result.printed_total_credits - earnedCredits) > 0.01) {
    warnings.push(`성적표의 취득학점(${result.printed_total_credits})과 계산한 이수 학점(${earnedCredits})이 다릅니다. 과목 목록을 확인해 주세요.`);
  }
  return { courses: evaluated, earnedCredits, gpa, gpaScale, gpaSource, warnings, detectedTrack: detectTrack(result) };
}

const TRACKS = ["복수전공", "부전공", "연합전공", "연계전공", "교직", "심화전공"] as const;

/** 성적표 머리의 다중전공 표시를 우선 쓰고, 없으면 과목 이수 구분(예: '부전공' 과목)으로 추정한다 */
export function detectTrack(result: CoursesResult): string | null {
  if (result.declared_track) return result.declared_track;
  for (const t of TRACKS) {
    const key = t === "교직" ? "교직" : t;
    if (result.courses.some((c) => c.raw_category.replace(/\s+/g, "").includes(key))) return t;
  }
  return null;
}

function statusOf(c: Course, isLatest: boolean): CourseStatus {
  if (!isLatest) return "제외(재수강 이전)";
  if (c.grade === "") return "제외(판독 불가)";
  if (c.grade === "F") return "제외(F)";
  if (c.grade === "NP" || c.grade === "U") return "제외(NP)";
  if (c.grade === "P") return "평점 제외(P)";
  return "반영";
}

export const isPassed = (c: EvaluatedCourse) => c.status === "반영" || c.status === "평점 제외(P)";
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;
