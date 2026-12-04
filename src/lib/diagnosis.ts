// 잔여 요건 진단 (서버 계산, AI 관여 없음) — docs/요건데이터형식.md §6
import { normalizeCourseName, isPassed } from "./courses";
import type { Area, ComponentDiagnosis, CurrentCourse, Diagnosis, EvaluatedCourse, Requirements } from "./types";

/** 이번 학기 수강 중 과목 표시 (성적표 과목과 구별) */
type Counted = EvaluatedCourse & { in_progress?: true };

/**
 * 진단 + (입력했다면) 이번 학기 수강 중 과목을 모두 이수했다고 본 진단(with_current).
 * 이수 학점·평점·통계에는 수강 중 과목을 넣지 않는다 — '반영 후' 값은 with_current에만 있다.
 */
export function diagnoseAll(courses: EvaluatedCourse[], req: Requirements, gpa: number | null, current: CurrentCourse[]): Diagnosis {
  const base = diagnose(courses, req, gpa);
  if (current.length === 0) return base;
  const asCourses: Counted[] = current.map((c) => ({ ...c, raw_category: "", grade: "", term: "이번 학기", status: "반영", in_progress: true }));
  const after = diagnose([...courses, ...asCourses], req, gpa);
  return { ...base, with_current: { courses: current, credits: round1(current.reduce((s, c) => s + c.credits, 0)), diagnosis: after } };
}

export function diagnose(courses: Counted[], req: Requirements, gpa: number | null = null): Diagnosis {
  const passed = courses.filter(isPassed) as Counted[];
  const passedNames = new Set(passed.map((c) => normalizeCourseName(c.name)));
  const earnedIn = (a: Area) => round1(passed.filter((c) => c.area === a).reduce((s, c) => s + c.credits, 0));

  const areas = req.areas.map((r) => {
    const earned = earnedIn(r.area);
    const bd = componentBreakdown(r, passed);
    // 구분별로 셀 수 있으면(영역의 모든 과목이 어느 구분에 대응) 구분별 부족의 합을 쓴다:
    // 전공필수가 남아도 전공기초 부족을 메우지 못하기 때문
    const areaShort = Math.max(0, r.required_credits - earned);
    const compShort = bd.complete ? bd.components!.reduce((s, c) => s + c.shortfall, 0) : 0;
    const shortfall = round1(Math.max(areaShort, compShort));
    const missing_courses = r.required_courses.filter((name) => !passedNames.has(normalizeCourseName(name)));
    return {
      area: r.area, required: r.required_credits, earned, shortfall, missing_courses, met: shortfall === 0 && missing_courses.length === 0,
      ...(bd.components ? { components: bd.components } : {}),
    };
  });

  const totalEarned = round1(passed.reduce((s, c) => s + c.credits, 0));
  const totalShortfall = req.total_credits === null ? 0 : round1(Math.max(0, req.total_credits - totalEarned));
  const areaShortSum = areas.reduce((s, a) => s + a.shortfall, 0);
  const warnings: string[] = [];
  if (req.total_credits !== null) {
    const areaRequired = req.areas.reduce((s, a) => s + a.required_credits, 0);
    if (areaRequired > req.total_credits) warnings.push(`영역별 필요 학점 합(${areaRequired})이 총 졸업 학점(${req.total_credits})보다 큽니다. 요건을 확인해 주세요.`);
  }
  // 졸업 최저 평점: 평점을 모르면(null) 충족으로 단정하지 않는다
  const gpaCheck = typeof req.min_gpa === "number" ? { value: gpa, min: req.min_gpa, met: gpa !== null && gpa >= req.min_gpa } : undefined;
  if (gpaCheck && gpa === null) warnings.push("성적표에서 평점을 읽지 못해 졸업 최저 평점을 확인하지 못했습니다.");
  return {
    areas,
    total: { required: req.total_credits, earned: totalEarned, shortfall: totalShortfall, met: totalShortfall === 0 },
    free_shortfall: round1(Math.max(0, totalShortfall - areaShortSum)),
    all_met: areas.every((a) => a.met) && totalShortfall === 0 && (gpaCheck?.met ?? true),
    warnings,
    ...(gpaCheck ? { gpa: gpaCheck } : {}),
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

/**
 * 구분별 필요·이수. 영역이 2개 이상의 구분으로 이뤄지고 학점 합이 맞을 때만 만든다.
 * 이수는 성적표의 이수 구분(raw_category)이 그 구분 이름과 같은 과목으로 센다. 하나도 대응되지 않으면 이수는 표시하지 않는다.
 */
function componentBreakdown(r: Requirements["areas"][number], passed: Counted[]): { components?: ComponentDiagnosis[]; complete?: boolean } {
  const comps = r.components ?? [];
  if (comps.length < 2 || comps.reduce((s, c) => s + c.credits, 0) !== r.required_credits) return {};
  const key = (s: string) => s.replace(/\s+/g, "");
  // 수강 중 과목은 어느 구분(예: 전공기초·전공필수)인지 몰라 구분별 계산에서 뺀다 → 구분별 부족은 보수적으로(덜 줄어든 값) 남는다
  const inArea = passed.filter((c) => c.area === r.area && !c.in_progress);
  const components = comps.map((c) => {
    const earned = round1(inArea.filter((x) => key(x.raw_category) === key(c.label)).reduce((s, x) => s + x.credits, 0));
    return { label: c.label, required: c.credits, earned, shortfall: round1(Math.max(0, c.credits - earned)) };
  });
  const labels = new Set(comps.map((c) => key(c.label)));
  // 모든 과목이 어느 구분에 대응되고, 모든 구분에 이수가 있을 때만 구분별 부족을 믿는다
  // (이수 0인 구분은 아직 안 들은 것인지 이수 구분을 잘못 읽은 것인지 구별할 수 없어서)
  const complete = inArea.length > 0 && inArea.every((x) => labels.has(key(x.raw_category))) && components.every((c) => c.earned > 0);
  return components.some((c) => c.earned > 0) ? { components, complete } : {};
}

const round1 = (x: number) => Math.round(x * 10) / 10;
