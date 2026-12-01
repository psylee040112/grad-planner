// 학점 통계 집계 (서버 계산). 동의한 건만, 5건 미만 그룹은 숫자를 공개하지 않는다.
import { LIMITS } from "./constants";

export interface StatRow { school: string; major: string; gpa: number; scale: number; earned: number | null }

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

export interface SchoolStats {
  school: Published;
  majors: Published[];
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

export function aggregate(rows: StatRow[], min: number = LIMITS.statsMinGroup): StatsResult {
  const bySchool = new Map<string, StatRow[]>();
  for (const r of rows) bySchool.set(r.school, [...(bySchool.get(r.school) ?? []), r]);

  const schools: SchoolStats[] = [];
  for (const [school, srows] of bySchool) {
    const byMajor = new Map<string, StatRow[]>();
    for (const r of srows) byMajor.set(r.major, [...(byMajor.get(r.major) ?? []), r]);

    // 1차: 5건 미만 학과 숨김
    const shown = new Set([...byMajor].filter(([, m]) => m.length >= min).map(([k]) => k));
    // 2차(차분 방지): 학교 공개 시, 학교 − 공개 학과 합이 1~4건이면 그 소수를 역산할 수 있으므로
    // 공개 학과 중 가장 작은 것부터 숨겨 나머지가 0건 또는 5건 이상이 되게 한다
    if (srows.length >= min) {
      const residual = () => srows.length - [...shown].reduce((s, k) => s + byMajor.get(k)!.length, 0);
      while (shown.size > 0 && residual() > 0 && residual() < min) {
        const smallest = [...shown].sort((a, b) => byMajor.get(a)!.length - byMajor.get(b)!.length)[0];
        shown.delete(smallest);
      }
    }

    schools.push({
      school: srows.length >= min ? { name: school, hidden: false, stats: summarize(srows) } : { name: school, hidden: true },
      majors: [...byMajor.keys()]
        .sort((a, b) => a.localeCompare(b, "ko"))
        .map((m) => (shown.has(m) && srows.length >= min ? { name: m, hidden: false as const, stats: summarize(byMajor.get(m)!) } : { name: m, hidden: true as const })),
    });
  }
  // 공개된 학교 먼저, 그다음 이름순
  schools.sort((a, b) => Number(a.school.hidden) - Number(b.school.hidden) || a.school.name.localeCompare(b.school.name, "ko"));
  return { totalIncluded: rows.length, schools, minGroup: min, generatedAt: new Date().toISOString() };
}
