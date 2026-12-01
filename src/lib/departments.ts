// 대학교 → 단과대학 → 학과(부) 목록 (화면·서버 공통, 비밀값 없음). 원본: data/universities.json, data/*-departments.json
// 지금은 부산대학교만 연다. 다른 대학은 학과 목록 파일을 만들고 아래 REGISTRY에 한 줄 추가하면 된다.
import pnu from "../../data/pnu-departments.json";

export const CUSTOM = "__custom__"; // '기타(직접 입력)' 선택값

interface Dept { name: string; majors?: string[] }
interface UniData { colleges: { name: string; departments: Dept[] }[] }

const REGISTRY: { name: string; data: UniData }[] = [{ name: "부산대학교", data: pnu as UniData }];

export const UNIVERSITIES: string[] = REGISTRY.map((r) => r.name);
/** 목록에 대학이 하나뿐이면 미리 골라 둔다 */
export const DEFAULT_UNIVERSITY = UNIVERSITIES.length === 1 ? UNIVERSITIES[0] : "";

export interface MajorOption {
  /** 저장 값 (예: "전기전자공학부 전자공학전공", 미배정은 "전기전자공학부") */
  value: string;
  /** 화면 표시 (예: "전기전자공학부 (전공 미배정)") */
  label: string;
}

const uni = (school: string) => REGISTRY.find((r) => r.name === school)?.data;

export function collegesOf(school: string): string[] {
  return uni(school)?.colleges.map((c) => c.name) ?? [];
}

export function majorOptions(school: string, college: string): MajorOption[] {
  const c = uni(school)?.colleges.find((x) => x.name === college);
  if (!c) return [];
  return c.departments.flatMap((d) =>
    d.majors?.length
      ? [{ value: d.name, label: `${d.name} (전공 미배정)` }, ...d.majors.map((m) => ({ value: `${d.name} ${m}`, label: `${d.name} ${m}` }))]
      : [{ value: d.name, label: d.name }],
  );
}

export function isListedMajor(school: string, college: string, major: string): boolean {
  return majorOptions(school, college).some((o) => o.value === major);
}
