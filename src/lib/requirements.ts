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

/**
 * 학점 합 검산: 영역 합 + (택일 요건 하나) = 총 졸업 학점인지. 맞지 않으면 화면에 보일 경고 문구.
 * 택일 요건이 없으면 영역 합이 총 학점보다 클 때만 경고(영역에 안 잡힌 자유 학점은 정상).
 */
export function checkTotals(req: Requirements, selectedTrack?: string | null): string | null {
  if (req.total_credits === null) return null;
  const sum = req.areas.reduce((s, a) => s + a.required_credits, 0);
  const tracks = req.tracks ?? [];
  if (tracks.length === 0) {
    return sum > req.total_credits ? `영역별 학점 합(${sum})이 총 졸업 학점(${req.total_credits})보다 큽니다. 겹쳐 더한 구분이 없는지 확인해 주세요.` : null;
  }
  const chosen = selectedTrack ? tracks.find((t) => t.name === selectedTrack) : undefined;
  // 학점이 고정된 택일(예: 심화전공 21, 부전공 21)로 맞는지 본다. 범위형(복수전공 45~)은 최솟값이라 합이 넘어도 정상
  const total = req.total_credits;
  const candidates = chosen ? [chosen] : tracks;
  if (candidates.some((t) => sum + t.credits === total || (t.credits >= total - sum && t === chosen))) return null;
  // 안내 자료에 먼저 적힌 것(대개 기본값, 예: 심화전공)으로 설명한다
  const base = chosen ?? tracks[0];
  const diff = total - (sum + base.credits);
  return `영역 합(${sum}) + ${base.name}(${base.credits}) = ${sum + base.credits}학점으로, 총 졸업 학점(${total})과 ${Math.abs(diff)}학점 ${diff > 0 ? "모자랍니다" : "넘칩니다"}. AI가 구분을 빠뜨렸거나 겹쳐 더했을 수 있으니 근거와 안내 자료를 확인해 주세요.`;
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

/**
 * 사용자가 고른 택일 요건(예: 부전공 21 → 일반선택)을 해당 영역의 학점·구성에 더한다.
 * 영역이 없으면 새로 만든다. 원본은 바꾸지 않는다.
 */
export function applyTrack(req: Requirements, name: string | null | undefined): Requirements {
  const t = name ? req.tracks?.find((x) => x.name === name) : undefined;
  if (!t) return { ...req, selected_track: null };
  const areas = req.areas.map((a) => ({ ...a, components: [...(a.components ?? [])] }));
  let target = areas.find((a) => a.area === t.area);
  if (!target) {
    target = { area: t.area, required_credits: 0, required_courses: [], evidence: `택일 요건: ${t.name} (${t.credits})`, components: [] };
    areas.push(target);
  }
  // 구성이 비어 있던 영역은 기존 학점을 자기 이름의 구성으로 먼저 적어 둔다
  if (target.components.length === 0 && target.required_credits > 0) target.components.push({ label: target.area, credits: target.required_credits });
  target.required_credits += t.credits;
  target.components.push({ label: t.name, credits: t.credits });
  return { ...req, areas: AREAS.filter((a) => areas.some((x) => x.area === a)).map((a) => areas.find((x) => x.area === a)!), selected_track: t.name };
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
