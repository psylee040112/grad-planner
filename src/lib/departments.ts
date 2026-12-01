// 부산대 단과대학·학과 목록 (화면·서버 공통, 비밀값 없음). 원본: data/pnu-departments.json
import data from "../../data/pnu-departments.json";

export const SCHOOL = "부산대학교";
export const CUSTOM = "__custom__"; // '기타(직접 입력)' 선택값

export interface MajorOption {
  /** 저장 값 (예: "전기전자공학부 전자공학전공", 미배정은 "전기전자공학부") */
  value: string;
  /** 화면 표시 (예: "전기전자공학부 (전공 미배정)") */
  label: string;
}

interface Dept { name: string; majors?: string[] }
const colleges = data.colleges as { name: string; departments: Dept[] }[];

export const COLLEGES: string[] = colleges.map((c) => c.name);

export function majorOptions(college: string): MajorOption[] {
  const c = colleges.find((x) => x.name === college);
  if (!c) return [];
  return c.departments.flatMap((d) =>
    d.majors?.length
      ? [{ value: d.name, label: `${d.name} (전공 미배정)` }, ...d.majors.map((m) => ({ value: `${d.name} ${m}`, label: `${d.name} ${m}` }))]
      : [{ value: d.name, label: d.name }],
  );
}

export function isListedMajor(college: string, major: string): boolean {
  return majorOptions(college).some((o) => o.value === major);
}
