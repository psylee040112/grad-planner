// 졸업요건 데이터 정리·검증·비교 (서버 계산, AI 관여 없음) — docs/요건데이터형식.md §5
import { AREAS, type Area } from "./constants";
import type { AreaRequirement, Requirements } from "./types";

/** AI 변환본에 같은 영역이 두 번 나오면 하나로 합친다(학점 합, 과목 합집합). 영역 순서는 AREAS 순으로 정렬 */
export function mergeDuplicateAreas(req: Requirements): { requirements: Requirements; warnings: string[] } {
  const warnings: string[] = [];
  const map = new Map<Area, AreaRequirement>();
  for (const a of req.areas) {
    const prev = map.get(a.area);
    if (!prev) {
      map.set(a.area, { ...a, required_courses: dedupe(a.required_courses) });
      continue;
    }
    warnings.push(`'${a.area}' 영역이 두 번 나와 하나로 합쳤습니다. 학점을 확인해 주세요.`);
    map.set(a.area, {
      area: a.area,
      required_credits: prev.required_credits + a.required_credits,
      required_courses: dedupe([...prev.required_courses, ...a.required_courses]),
      evidence: prev.evidence || a.evidence,
      components: [...(prev.components ?? []), ...(a.components ?? [])],
    });
  }
  const areas = AREAS.filter((a) => map.has(a)).map((a) => map.get(a)!);
  return { requirements: { ...req, areas }, warnings };
}

/** 사용자 확정본 검증(스키마 검사 뒤 추가 규칙). 오류 문구 배열 반환 */
export function checkConfirmed(req: Requirements): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const a of req.areas) {
    if (seen.has(a.area)) errors.push("같은 영역이 두 번 들어 있습니다. 하나로 합쳐 주세요.");
    seen.add(a.area);
    if (a.required_credits === 0 && a.required_courses.length === 0) errors.push(`'${a.area}'에 필요 학점이나 필수 과목을 넣어 주세요.`);
  }
  if (req.areas.length === 0 && req.total_credits === null) errors.push("요건을 하나 이상 넣어 주세요.");
  return [...new Set(errors)];
}

/** 비교용 정규형: 과목명 공백 정리·정렬, 영역 순서 고정 */
function canonical(req: Requirements) {
  return {
    total_credits: req.total_credits,
    areas: AREAS.filter((a) => req.areas.some((x) => x.area === a)).map((a) => {
      const x = req.areas.find((y) => y.area === a)!;
      return { area: a, c: x.required_credits, courses: x.required_courses.map((s) => s.trim()).filter(Boolean).sort() };
    }),
  };
}

/** 사용자가 AI 변환본의 숫자·영역·필수 과목을 바꿨는지 (근거 문장·메모 변경은 수정으로 보지 않음) */
export function requirementsEdited(ai: Requirements, confirmed: Requirements): boolean {
  return JSON.stringify(canonical(ai)) !== JSON.stringify(canonical(confirmed));
}

const dedupe = (xs: string[]) => [...new Set(xs.map((s) => s.trim()).filter(Boolean))];
