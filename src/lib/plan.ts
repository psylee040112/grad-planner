// 수강 계획: 지시문 변수 만들기 + AI 초안 서버 검증 — docs/요건데이터형식.md §7
import type { Diagnosis, Plan } from "./types";

export interface PlanContext {
  remainingSemesters: number;
  maxCreditsPerSemester: number;
  diagnosis: Diagnosis;
}

export interface PlanCheck {
  valid: boolean;
  /** 규칙 위반(초안을 그대로 쓰면 안 됨) */
  errors: string[];
  /** 위반은 아니지만 알려야 할 것 */
  warnings: string[];
  infeasible: boolean;
  capacity: number;
  /** 필요 학점 = max(총 부족, 영역별 부족 합) */
  needed: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function neededCredits(d: Diagnosis) {
  return r1(Math.max(d.total.shortfall, d.areas.reduce((s, a) => s + a.shortfall, 0)));
}

export function planPromptVars(c: PlanContext): Record<string, string> {
  const d = c.diagnosis;
  const short = d.areas.filter((a) => a.shortfall > 0).map((a) => `${a.area} ${a.shortfall}학점`);
  const missing = d.areas.flatMap((a) => a.missing_courses.map((m) => `${a.area}: ${m}`));
  return {
    RemainingSemesters: String(c.remainingSemesters),
    MaxCreditsPerSemester: String(c.maxCreditsPerSemester),
    AreaShortfalls: short.length ? short.join(", ") : "없음",
    MissingCourses: missing.length ? missing.join(", ") : "없음",
    FreeShortfall: `${d.free_shortfall}학점`,
    TotalShortfall: `${neededCredits(d)}학점`,
    Capacity: `${c.remainingSemesters * c.maxCreditsPerSemester}학점`,
  };
}

export function checkPlan(plan: Plan, c: PlanContext): PlanCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const d = c.diagnosis;
  const capacity = c.remainingSemesters * c.maxCreditsPerSemester;
  const needed = neededCredits(d);
  const infeasible = needed > capacity;

  // 1. 학기 수·번호
  if (plan.semesters.length !== c.remainingSemesters) errors.push(`학기 수가 ${plan.semesters.length}개입니다. 남은 학기 수(${c.remainingSemesters})와 같아야 합니다.`);
  plan.semesters.forEach((s, i) => {
    if (s.index !== i + 1) errors.push(`학기 번호가 1부터 차례대로가 아닙니다(${i + 1}번째가 ${s.index}).`);
  });

  // 2. 학기별 합계·최대 학점
  for (const s of plan.semesters) {
    const sum = r1(s.items.reduce((t, it) => t + it.credits, 0));
    if (Math.abs(sum - s.total_credits) > 0.01) errors.push(`${s.index}학기 합계(${s.total_credits})가 영역별 학점 합(${sum})과 다릅니다.`);
    if (Math.max(sum, s.total_credits) > c.maxCreditsPerSemester + 0.01)
      errors.push(`${s.index}학기 계획 학점(${Math.max(sum, s.total_credits)})이 최대 학점(${c.maxCreditsPerSemester})을 넘었습니다.`);
  }

  // 3. 부족 학점 충족 (기간 내 불가능하면 경고만)
  const plannedBy = new Map<string, number>();
  for (const s of plan.semesters) for (const it of s.items) plannedBy.set(it.area, (plannedBy.get(it.area) ?? 0) + it.credits);
  const plannedTotal = r1([...plannedBy.values()].reduce((a, b) => a + b, 0));
  if (infeasible) {
    warnings.push(`남은 ${c.remainingSemesters}학기 동안 최대 학점으로 들어도 ${r1(needed - capacity)}학점이 부족합니다. 계절학기나 학기 연장을 고려하세요.`);
  } else {
    for (const a of d.areas) {
      const p = r1(plannedBy.get(a.area) ?? 0);
      if (p + 0.01 < a.shortfall) errors.push(`계획을 모두 들어도 ${a.area}이(가) ${r1(a.shortfall - p)}학점 부족합니다.`);
    }
    if (plannedTotal + 0.01 < needed) errors.push(`계획 학점 합(${plannedTotal})이 필요 학점(${needed})보다 적습니다.`);
  }

  // 4. 추천 과목은 미이수 필수 과목 안에서만
  const allowed = new Set(d.areas.flatMap((a) => a.missing_courses));
  const invented = [...new Set(plan.semesters.flatMap((s) => s.items.flatMap((it) => it.suggested_courses)).filter((n) => !allowed.has(n)))];
  if (invented.length) errors.push(`진단에 없는 과목이 추천됐습니다: ${invented.join(", ")}`);

  // 참고: 필수 과목이 계획에 빠졌으면 경고
  const suggested = new Set(plan.semesters.flatMap((s) => s.items.flatMap((it) => it.suggested_courses)));
  const notPlaced = [...allowed].filter((m) => !suggested.has(m));
  if (notPlaced.length) warnings.push(`계획에 넣지 않은 필수 과목: ${notPlaced.join(", ")}`);

  return { valid: errors.length === 0, errors, warnings, infeasible, capacity, needed };
}
