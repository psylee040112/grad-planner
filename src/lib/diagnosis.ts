// 잔여 요건 진단 (서버 계산, AI 관여 없음) — docs/요건데이터형식.md §6
import { normalizeCourseName, isPassed } from "./courses";
import type { Area, Diagnosis, EvaluatedCourse, Requirements } from "./types";

export function diagnose(courses: EvaluatedCourse[], req: Requirements): Diagnosis {
  const passed = courses.filter(isPassed);
  const passedNames = new Set(passed.map((c) => normalizeCourseName(c.name)));
  const earnedIn = (a: Area) => round1(passed.filter((c) => c.area === a).reduce((s, c) => s + c.credits, 0));

  const areas = req.areas.map((r) => {
    const earned = earnedIn(r.area);
    const shortfall = round1(Math.max(0, r.required_credits - earned));
    const missing_courses = r.required_courses.filter((name) => !passedNames.has(normalizeCourseName(name)));
    return { area: r.area, required: r.required_credits, earned, shortfall, missing_courses, met: shortfall === 0 && missing_courses.length === 0 };
  });

  const totalEarned = round1(passed.reduce((s, c) => s + c.credits, 0));
  const totalShortfall = req.total_credits === null ? 0 : round1(Math.max(0, req.total_credits - totalEarned));
  const areaShortSum = areas.reduce((s, a) => s + a.shortfall, 0);
  const warnings: string[] = [];
  if (req.total_credits !== null) {
    const areaRequired = req.areas.reduce((s, a) => s + a.required_credits, 0);
    if (areaRequired > req.total_credits) warnings.push(`영역별 필요 학점 합(${areaRequired})이 총 졸업 학점(${req.total_credits})보다 큽니다. 요건을 확인해 주세요.`);
  }
  return {
    areas,
    total: { required: req.total_credits, earned: totalEarned, shortfall: totalShortfall, met: totalShortfall === 0 },
    free_shortfall: round1(Math.max(0, totalShortfall - areaShortSum)),
    all_met: areas.every((a) => a.met) && totalShortfall === 0,
    warnings,
  };
}

/** 사용자가 고친 과목 영역을 AI 추출본에 적용. 화면에서는 {index, area}만 받는다(학점·성적 변경 불가) */
export function applyAreaEdits<T extends { area: Area }>(courses: T[], edits: { index: number; area: Area }[]): { courses: T[]; changed: number } {
  const out = courses.map((c) => ({ ...c }));
  let changed = 0;
  for (const e of edits) {
    if (!Number.isInteger(e.index) || e.index < 0 || e.index >= out.length) throw new Error(`잘못된 과목 번호: ${e.index}`);
    if (out[e.index].area !== e.area) {
      out[e.index].area = e.area;
      changed++;
    }
  }
  return { courses: out, changed };
}

const round1 = (x: number) => Math.round(x * 10) / 10;
