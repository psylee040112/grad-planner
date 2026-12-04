// 졸업요건 데이터 정리·검증·비교 (서버 계산, AI 관여 없음) — docs/요건데이터형식.md §5
import { AREAS, type Area } from "./constants";
import type { AreaRequirement, Requirements, Track } from "./types";

/** AI 변환본에 같은 영역이 두 번 나오면 하나로 합친다(학점 합, 과목 합집합). 영역 순서는 AREAS 순으로 정렬 */
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 영역 학점이 구분별 학점(components) 합과 다르고 가장 큰 구분과 같으면, AI가 합산을 빠뜨린 것으로 보고 합으로 맞춘다.
 * (2026-12-04: '전공기초 9 + 전공필수 9'를 components에는 적고 required_credits는 9로 둔 사례)
 */
export function fixComponentSums(req: Requirements): { requirements: Requirements; warnings: string[] } {
  const warnings: string[] = [];
  const areas = req.areas.map((a) => {
    const comps = a.components ?? [];
    const sum = comps.reduce((s, c) => s + c.credits, 0);
    if (comps.length >= 2 && sum > a.required_credits && a.required_credits === Math.max(...comps.map((c) => c.credits))) {
      warnings.push(`'${a.area}' 학점을 구분별 합(${comps.map((c) => `${c.label} ${c.credits}`).join(" + ")} = ${sum})으로 맞췄습니다. 근거와 비교해 확인해 주세요.`);
      return { ...a, required_credits: sum };
    }
    return a;
  });
  return { requirements: { ...req, areas }, warnings };
}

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
  // 전공 이수 방법은 화면에서 학점을 직접 넣을 수 있으므로 다시 검사한다
  for (const t of req.tracks ?? []) {
    const okName = typeof t.name === "string" && t.name.trim().length > 0 && t.name.length <= 20;
    const okCredits = Number.isInteger(t.credits) && t.credits >= 1 && t.credits <= 200;
    if (!okName || !okCredits || !(AREAS as readonly string[]).includes(t.area)) errors.push("전공 이수 방법의 학점은 1~200 사이 정수로 넣어 주세요.");
  }
  if ((req.tracks ?? []).length > 7) errors.push("전공 이수 방법이 너무 많습니다.");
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

/** 택일 요건 이름 (학칙 제51조: 심화전공을 하지 않으면 복수전공·부전공 등 중 하나) */
export const TRACK_NAMES = ["심화전공", "복수전공", "부전공", "연합전공", "연계전공", "교직"] as const;

/**
 * notes에서 택일 요건 문장(택일 이름을 2개 이상 언급)을 뺀다. 택일 요건이 ③에서 다뤄질 때만 쓴다
 * (택일을 하나도 못 정리했으면 그 문장이 유일한 단서이므로 남긴다).
 */
export function stripTrackNotes(notes: string): string {
  return notes
    .split(/(?<=[.。!?])\s+|\n+/)
    .filter((s) => TRACK_NAMES.filter((t) => s.includes(t)).length < 2)
    .join(" ")
    .trim();
}

/** 처리 방법 메모(예: '…48을 tracks에 반영함')는 학생에게 보일 문장이 아니므로 뺀다 */
export function cleanNotes(notes: string): string {
  return notes
    .split(/(?<=[.。!?])\s+|\n+/)
    .filter((s) => !/(^|[^a-z_])(tracks|areas|components|required_credits|notes)([^a-z_]|$)/i.test(s))
    .join(" ")
    .trim();
}

/**
 * 성적표로 정한 택일 요건: 성적표에 다중전공(부전공 등) 표시·과목이 있으면 그것, 없으면 심화전공(학칙 제51조).
 * 안내 자료의 선택지(tracks)에서 같은 이름을 찾는다. 못 찾으면 name만 돌려준다(학점은 사용자가 입력).
 */
export function trackFromTranscript(tracks: { name: string }[], detected: string | null | undefined): { name: string; inList: boolean; reason: "detected" | "default" } {
  const name = detected || "심화전공";
  const found = tracks.find((t) => t.name === name || t.name.includes(name) || name.includes(t.name));
  return { name: found?.name ?? name, inList: !!found, reason: detected ? "detected" : "default" };
}

/**
 * 택일 요건의 근거 확인: 근거 문장에 그 학점 숫자가 있어야 하고, 텍스트 자료면 근거 문장이 원문에 있어야 한다.
 * 확인되지 않은 선택지는 뺀다(AI가 학점을 지어낸 경우 — 2026-12-04 학점 미기재 자료에서 발생).
 */
export function verifyTracks(req: Requirements, sourceText?: string): { requirements: Requirements; warnings: string[] } {
  const squash = (s: string) => s.normalize("NFKC").replace(/\s+/g, "");
  const src = sourceText ? squash(sourceText) : null;
  const kept: Track[] = [];
  const dropped: string[] = [];
  for (const t of req.tracks ?? []) {
    const ev = t.evidence ?? "";
    const hasNumber = new RegExp(`(^|[^0-9])${t.credits}([^0-9]|$)`).test(ev.normalize("NFKC"));
    // 원문 대조: 근거 문장이 그대로 있거나, 원문에 '이름 … 학점'이 가까이(15자 안) 붙어 있으면 인정
    const near = src !== null && new RegExp(`${escapeRe(squash(t.name))}.{0,15}?(^|[^0-9])${t.credits}([^0-9]|$)`).test(src);
    const inSource = src === null || (ev.trim().length > 0 && src.includes(squash(ev))) || near;
    if (hasNumber && inSource) kept.push(t);
    else dropped.push(t.name);
  }
  const warnings = dropped.length ? [`안내 자료에서 학점 근거를 찾지 못한 전공 이수 방법(${dropped.join(", ")})은 뺐습니다. 학과 안내 원문에서 학점을 확인해 주세요.`] : [];
  return { requirements: { ...req, tracks: kept }, warnings };
}
