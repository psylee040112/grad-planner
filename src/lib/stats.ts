// 학점 통계 집계 (서버 계산). 동의한 건만, 5건 미만 그룹은 숫자를 공개하지 않는다.
// 묶음: 대학교 → 단과대학 → 학과. 지금은 부산대학교만 있지만 다른 대학이 들어와도 그대로 동작한다.
import { LIMITS } from "./constants";

export interface StatRow { school: string; college: string; major: string; gpa: number; scale: number; earned: number | null }

export const GPA_BINS = [
  { label: "2.5 미만", min: 0, max: 2.5 },
  { label: "2.5~3.0", min: 2.5, max: 3.0 },
  { label: "3.0~3.5", min: 3.0, max: 3.5 },
  { label: "3.5~4.0", min: 3.5, max: 4.0 },
  { label: "4.0~4.5", min: 4.0, max: 4.5001 },
] as const;

export interface GroupStats {
  count: number;
  avgGpa: number;
  avgEarned: number | null;
  /** 구간별 비율(%) — 건수는 공개하지 않는다 */
  distribution: number[];
}

export type Published = { name: string; hidden: false; stats: GroupStats } | { name: string; hidden: true };

export interface CollegeStats {
  college: Published;
  majors: Published[];
}

export interface SchoolStats {
  school: Published;
  colleges: CollegeStats[];
}

export interface StatsResult {
  totalIncluded: number;
  schools: SchoolStats[];
  minGroup: number;
  generatedAt: string;
}

/** 4.3·4.0 만점 평점을 4.5 만점으로 환산(근사) */
export const to45 = (gpa: number, scale: number) => Math.min(4.5, (gpa * 4.5) / (scale || 4.5));

function summarize(rows: StatRow[]): GroupStats {
  const g = rows.map((r) => to45(r.gpa, r.scale));
  const earned = rows.map((r) => r.earned).filter((x): x is number => typeof x === "number");
  const distribution = GPA_BINS.map((b) => Math.round((g.filter((x) => x >= b.min && x < b.max).length / g.length) * 100));
  return {
    count: rows.length,
    avgGpa: Math.round((g.reduce((a, b) => a + b, 0) / g.length) * 100) / 100,
    avgEarned: earned.length ? Math.round((earned.reduce((a, b) => a + b, 0) / earned.length) * 10) / 10 : null,
    distribution,
  };
}

const groupBy = (rows: StatRow[], key: (r: StatRow) => string) => {
  const m = new Map<string, StatRow[]>();
  for (const r of rows) m.set(key(r), [...(m.get(key(r)) ?? []), r]);
  return m;
};

/**
 * 하위 그룹 중 공개할 것. ① 5건 미만은 숨김 ② 차분 방지: 상위가 공개될 때
 * '상위 − 공개 하위 합'이 1~4건이면 그 소수를 빼기로 알 수 있으므로, 공개 하위 중 가장 작은 것부터 숨긴다.
 */
function publishable(parentCount: number, groups: Map<string, StatRow[]>, min: number, parentShown: boolean): Set<string> {
  if (!parentShown) return new Set();
  const shown = new Set([...groups].filter(([, g]) => g.length >= min).map(([k]) => k));
  const residual = () => parentCount - [...shown].reduce((s, k) => s + groups.get(k)!.length, 0);
  while (shown.size > 0 && residual() > 0 && residual() < min) {
    const smallest = [...shown].sort((a, b) => groups.get(a)!.length - groups.get(b)!.length)[0];
    shown.delete(smallest);
  }
  return shown;
}

const pub = (name: string, rows: StatRow[], show: boolean): Published => (show ? { name, hidden: false, stats: summarize(rows) } : { name, hidden: true });
const byName = (a: string, b: string) => a.localeCompare(b, "ko");

export function aggregate(rows: StatRow[], min: number = LIMITS.statsMinGroup): StatsResult {
  const schools: SchoolStats[] = [];
  for (const [school, srows] of groupBy(rows, (r) => r.school)) {
    const schoolShown = srows.length >= min;
    const byCollege = groupBy(srows, (r) => r.college);
    const shownColleges = publishable(srows.length, byCollege, min, schoolShown);

    const colleges: CollegeStats[] = [...byCollege.keys()].sort(byName).map((college) => {
      const crows = byCollege.get(college)!;
      const collegeShown = shownColleges.has(college);
      const byMajor = groupBy(crows, (r) => r.major);
      const shownMajors = publishable(crows.length, byMajor, min, collegeShown);
      return {
        college: pub(college, crows, collegeShown),
        majors: [...byMajor.keys()].sort(byName).map((m) => pub(m, byMajor.get(m)!, shownMajors.has(m))),
      };
    });
    // 공개된 단과대학 먼저
    colleges.sort((a, b) => Number(a.college.hidden) - Number(b.college.hidden) || byName(a.college.name, b.college.name));
    schools.push({ school: pub(school, srows, schoolShown), colleges });
  }
  schools.sort((a, b) => Number(a.school.hidden) - Number(b.school.hidden) || byName(a.school.name, b.school.name));
  return { totalIncluded: rows.length, schools, minGroup: min, generatedAt: new Date().toISOString() };
}
