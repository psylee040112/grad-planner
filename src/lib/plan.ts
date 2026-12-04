// 수강 계획: 지시문 변수 만들기 + AI 초안 서버 검증 — docs/요건데이터형식.md §7
// 남은 학기 수는 '이번 학기 포함'. 이번 학기(1학기)는 서버가 채우고, AI는 다음 학기부터만 계획한다.
import type { CurrentCourse, Diagnosis, Plan, PlanItem, PlanSemester } from "./types";

export interface PlanContext {
  /** 이번 학기 포함 남은 학기 수 */
  remainingSemesters: number;
  maxCreditsPerSemester: number;
  diagnosis: Diagnosis;
  /** 이번 학기 수강 중 과목 (입력 안 했으면 []) */
  current: CurrentCourse[];
}

export interface PlanCheck {
  valid: boolean;
  /** 규칙 위반(초안을 그대로 쓰면 안 됨) */
  errors: string[];
  /** 위반은 아니지만 알려야 할 것 */
  warnings: string[];
  infeasible: boolean;
  capacity: number;
  /** 필요 학점 = max(총 부족, 영역별 부족 합) — 이번 학기 과목을 입력했으면 그 과목을 마친 뒤 기준 */
  needed: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;

export function neededCredits(d: Diagnosis) {
  return r1(Math.max(d.total.shortfall, d.areas.reduce((s, a) => s + a.shortfall, 0)));
}

/** AI가 계획할 학기 수 = 남은 학기 - 이번 학기 */
export const futureSemesters = (c: PlanContext) => Math.max(0, c.remainingSemesters - 1);

/** 계획 기준 진단: 이번 학기 과목을 입력했으면 '이수 예정 반영 후' 값 */
export const targetDiagnosis = (c: PlanContext): Diagnosis => (c.current.length && c.diagnosis.with_current ? c.diagnosis.with_current.diagnosis : c.diagnosis);

export function planPromptVars(c: PlanContext): Record<string, string> {
  const d = targetDiagnosis(c);
  const n = futureSemesters(c);
  const short = d.areas.filter((a) => a.shortfall > 0).map((a) => `${a.area} ${a.shortfall}학점`);
  const missing = d.areas.flatMap((a) => a.missing_courses.map((m) => `${a.area}: ${m}`));
  return {
    RemainingSemesters: String(n),
    MaxCreditsPerSemester: String(c.maxCreditsPerSemester),
    CurrentSemester: c.current.length
      ? `이번 학기에 ${c.current.map((x) => `${x.name}(${x.area} ${x.credits})`).join(", ")}을(를) 듣고 있으며, 아래 숫자는 이 과목을 모두 이수했다고 본 값입니다.`
      : "이번 학기 수강 과목은 입력되지 않았습니다. 아래 숫자는 지금까지 이수한 과목만으로 계산한 값입니다.",
    AreaShortfalls: short.length ? short.join(", ") : "없음",
    MissingCourses: missing.length ? missing.join(", ") : "없음",
    FreeShortfall: `${d.free_shortfall}학점`,
    TotalShortfall: `${neededCredits(d)}학점`,
    Capacity: `${n * c.maxCreditsPerSemester}학점`,
  };
}

/** 이번 학기 줄: 입력한 과목을 영역별로 묶어 서버가 만든다 */
export function currentSemester(current: CurrentCourse[]): PlanSemester {
  if (current.length === 0) return { index: 1, items: [], total_credits: 0, note: "수강 중인 과목을 입력하지 않아 이번 학기는 계획에서 뺐습니다.", current: "missing" };
  const byArea = new Map<string, PlanItem>();
  for (const c of current) {
    const it = byArea.get(c.area) ?? { area: c.area, credits: 0, suggested_courses: [] };
    it.credits = r1(it.credits + c.credits);
    it.suggested_courses.push(c.name);
    byArea.set(c.area, it);
  }
  return { index: 1, items: [...byArea.values()], total_credits: r1(current.reduce((s, c) => s + c.credits, 0)), note: "수강 중인 과목", current: "entered" };
}

/** 화면·저장용 최종 계획: 이번 학기(서버) + AI가 만든 다음 학기들(번호를 2부터 다시 매김) */
export function composePlan(ai: Plan | null, c: PlanContext): Plan {
  const future = (ai?.semesters ?? []).map((s, i) => ({ ...s, index: i + 2, current: undefined }));
  const summary = ai?.summary ?? (futureSemesters(c) === 0 ? "남은 학기가 이번 학기뿐이라 다음 학기 계획은 없습니다." : "");
  return { semesters: [currentSemester(c.current), ...future], summary };
}

/** 최종 계획의 이번 학기가 입력한 과목과 정확히 같은지 (영역별 학점·과목명). 다른 과목이 끼어 있으면 오류 */
export function currentSemesterErrors(plan: Plan, current: CurrentCourse[]): string[] {
  const first = plan.semesters[0];
  if (!first || first.index !== 1) return ["이번 학기 줄이 없습니다."];
  const key = (items: PlanItem[]) =>
    items
      .filter((it) => it.credits > 0 || it.suggested_courses.length)
      .map((it) => `${it.area}:${r1(it.credits)}:${[...it.suggested_courses].sort().join("|")}`)
      .sort()
      .join(",");
  if (key(first.items) !== key(currentSemester(current).items)) return ["이번 학기에 입력한 수강 과목 외의 과목·학점이 들어 있습니다."];
  return [];
}

/** AI 초안(다음 학기부터) 검증 + 합친 계획의 이번 학기 검증 */
export function checkPlan(ai: Plan | null, c: PlanContext): PlanCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const d = targetDiagnosis(c);
  const n = futureSemesters(c);
  const capacity = n * c.maxCreditsPerSemester;
  const needed = neededCredits(d);
  const infeasible = needed > capacity;
  const semesters = ai?.semesters ?? [];

  // 0. 이번 학기
  if (ai && semesters.length === n + 1) errors.push("AI가 이번 학기까지 계획했습니다. 이번 학기는 입력한 수강 과목만으로 채워야 합니다.");
  errors.push(...currentSemesterErrors(composePlan(ai, c), c.current));
  const currentSum = r1(c.current.reduce((s, x) => s + x.credits, 0));
  if (currentSum > c.maxCreditsPerSemester) warnings.push(`이번 학기 수강 과목 합(${currentSum})이 입력한 학기당 최대 학점(${c.maxCreditsPerSemester})보다 큽니다. 다음 학기부터의 계획에는 ${c.maxCreditsPerSemester}학점을 적용했습니다.`);

  // 1. 학기 수·번호 (AI가 만든 다음 학기들)
  if (!(ai && semesters.length === n + 1) && semesters.length !== n) errors.push(`다음 학기부터의 학기 수가 ${semesters.length}개입니다. ${n}개여야 합니다.`);
  semesters.forEach((s, i) => {
    if (s.index !== i + 1) errors.push(`학기 번호가 1부터 차례대로가 아닙니다(${i + 1}번째가 ${s.index}).`);
  });

  // 2. 학기별 합계·최대 학점
  for (const [i, s] of semesters.entries()) {
    const label = `${i + 2}학기`;
    const sum = r1(s.items.reduce((t, it) => t + it.credits, 0));
    if (Math.abs(sum - s.total_credits) > 0.01) errors.push(`${label} 합계(${s.total_credits})가 영역별 학점 합(${sum})과 다릅니다.`);
    if (Math.max(sum, s.total_credits) > c.maxCreditsPerSemester + 0.01)
      errors.push(`${label} 계획 학점(${Math.max(sum, s.total_credits)})이 최대 학점(${c.maxCreditsPerSemester})을 넘었습니다.`);
  }

  // 3. 부족 학점 충족 (기간 내 불가능하면 경고만)
  const plannedBy = new Map<string, number>();
  for (const s of semesters) for (const it of s.items) plannedBy.set(it.area, (plannedBy.get(it.area) ?? 0) + it.credits);
  const plannedTotal = r1([...plannedBy.values()].reduce((a, b) => a + b, 0));
  const after = c.current.length ? "이번 학기 과목을 마친 뒤에도 " : "";
  if (infeasible) {
    if (n === 0 && c.current.length === 0)
      warnings.push(`남은 학기가 이번 학기뿐이고 수강 중인 과목을 입력하지 않아, 이번 학기를 마친 뒤 남는 학점을 계산할 수 없습니다(지금 기준 ${needed}학점 부족).`);
    else if (n === 0) warnings.push(`이번 학기 과목을 마쳐도 ${needed}학점이 부족합니다. 계절학기나 학기 연장을 고려하세요.`);
    else warnings.push(`${after}다음 ${n}학기 동안 최대 학점으로 들어도 ${r1(needed - capacity)}학점이 부족합니다. 계절학기나 학기 연장을 고려하세요.`);
  } else {
    for (const a of d.areas) {
      const p = r1(plannedBy.get(a.area) ?? 0);
      if (p + 0.01 < a.shortfall) errors.push(`계획을 모두 들어도 ${a.area}이(가) ${r1(a.shortfall - p)}학점 부족합니다.`);
    }
    if (plannedTotal + 0.01 < needed) errors.push(`계획 학점 합(${plannedTotal})이 필요 학점(${needed})보다 적습니다.`);
  }

  // 4. 추천 과목은 미이수 필수 과목 안에서만 (이번 학기 과목은 서버가 넣은 것이라 제외)
  const allowed = new Set(d.areas.flatMap((a) => a.missing_courses));
  const invented = [...new Set(semesters.flatMap((s) => s.items.flatMap((it) => it.suggested_courses)).filter((x) => !allowed.has(x)))];
  if (invented.length) errors.push(`진단에 없는 과목이 추천됐습니다: ${invented.join(", ")}`);

  // 참고: 필수 과목이 계획에 빠졌으면 경고
  const suggested = new Set(semesters.flatMap((s) => s.items.flatMap((it) => it.suggested_courses)));
  const notPlaced = [...allowed].filter((m) => !suggested.has(m));
  if (notPlaced.length && n > 0) warnings.push(`계획에 넣지 않은 필수 과목: ${notPlaced.join(", ")}`);

  return { valid: errors.length === 0, errors, warnings, infeasible, capacity, needed };
}
