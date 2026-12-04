"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AREAS, type Area } from "@/lib/constants";
import { stripTrackNotes, trackFromTranscript } from "@/lib/requirements";
import type { Component, Requirements, Track } from "@/lib/types";

interface AreaDraft {
  key: number;
  area: Area;
  credits: string;
  courses: string;
  evidence: string;
  components: Component[];
}

const SELECT = "h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm";
/** 성적표의 다중전공 학점을 사용자가 직접 넣는 선택지 */
const CUSTOM = "__custom__";
let nextKey = 1;

function toDraft(r: Requirements) {
  return {
    total: r.total_credits === null ? "" : String(r.total_credits),
    minGpa: typeof r.min_gpa === "number" ? String(r.min_gpa) : "",
    areas: r.areas.map((a) => ({
      key: nextKey++,
      area: a.area,
      credits: String(a.required_credits),
      courses: a.required_courses.join(", "),
      evidence: a.evidence,
      components: a.components ?? [],
    })),
  };
}

/** 화면 입력 → 요건 데이터. 오류가 있으면 문구 반환 */
function fromDraft(total: string, minGpa: string, areas: AreaDraft[], base: Requirements): Requirements | string {
  if (total.trim() && !/^\d+$/.test(total.trim())) return "총 졸업 학점은 정수로 넣어 주세요.";
  const g = minGpa.trim();
  if (g && (!/^\d(\.\d{1,2})?$/.test(g) || Number(g) > 4.5)) return "졸업 최저 평점은 0~4.5 사이 숫자로 넣어 주세요 (예: 2.0).";
  const seen = new Set<Area>();
  for (const a of areas) {
    if (seen.has(a.area)) return "같은 영역이 두 번 들어 있습니다. 하나로 합쳐 주세요.";
    seen.add(a.area);
    if (!/^\d+$/.test(a.credits.trim()) || Number(a.credits) > 200) return `'${a.area}'의 필요 학점을 0~200 사이 정수로 넣어 주세요.`;
  }
  return {
    total_credits: total.trim() ? Number(total) : null,
    min_gpa: g ? Number(g) : null,
    total_evidence: base.total_evidence,
    notes: base.notes,
    tracks: base.tracks ?? [],
    areas: areas.map((a) => ({
      area: a.area,
      required_credits: Number(a.credits),
      required_courses: a.courses.split(/[,，\n]/).map((s) => s.trim()).filter(Boolean),
      evidence: a.evidence.slice(0, 150),
      components: a.components,
    })),
  };
}

export function RequirementsStep({
  ai,
  initial,
  detectedTrack,
  warnings,
  busy,
  onBack,
  onConfirm,
}: {
  ai: Requirements;
  /** 이전에 확정한 값이 있으면 그것으로 시작 (뒤로 가도 수정 내용 유지) */
  initial?: Requirements | null;
  /** 성적표에서 확인한 다중전공 종류 → 같은 이름의 택일 요건을 미리 고른다 */
  detectedTrack?: string | null;
  warnings: string[];
  busy: string | null;
  onBack: () => void;
  onConfirm: (r: Requirements, selectedTrack: string | null) => void;
}) {
  const [draft] = useState(() => toDraft(initial ?? ai));
  const [total, setTotal] = useState(draft.total);
  const [minGpa, setMinGpa] = useState(draft.minGpa);
  const [areas, setAreas] = useState<AreaDraft[]>(draft.areas);
  const [error, setError] = useState<string | null>(null);
  // 뒤로 갔다 오면 직접 넣은 택일(학점 입력)도 선택지로 남도록 확정본의 목록을 쓴다
  const tracks = (initial ?? ai).tracks ?? [];
  // 성적표 기준으로 정한다: 다중전공 과목이 있으면 그것, 없으면 심화전공(학칙 제51조)
  const auto = trackFromTranscript(tracks, detectedTrack);
  // 성적표에 다중전공이 있는데 안내 자료에 그 학점이 없으면 → 학점만 입력받는다
  const needCredits = !!detectedTrack && !auto.inList;
  const autoTrack = auto.inList ? auto.name : needCredits ? CUSTOM : "";
  const [track, setTrack] = useState<string>(initial ? (initial.selected_track ?? "") : autoTrack);
  const [customCredits, setCustomCredits] = useState("");
  // 택일을 ③에서 다루면(선택지가 있거나 성적표로 정해지면) 노란 상자에서 택일 문장은 뺀다
  const shownNotes = tracks.length > 0 || detectedTrack ? stripTrackNotes(ai.notes) : ai.notes;
  const unused = AREAS.filter((a) => !areas.some((x) => x.area === a));

  const update = (key: number, patch: Partial<AreaDraft>) => {
    setAreas((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
    setError(null);
  };

  function submit() {
    const r = fromDraft(total, minGpa, areas, ai);
    if (typeof r === "string") return setError(r);
    if (r.areas.length === 0 && r.total_credits === null) return setError("요건을 하나 이상 넣어 주세요.");
    let list: Track[] = tracks;
    let chosen = track;
    if (track === CUSTOM) {
      const c = customCredits.trim();
      if (!c) chosen = ""; // 학점을 모르면 넣지 않는다
      else if (!/^\d+$/.test(c) || Number(c) < 1 || Number(c) > 200) return setError(`${detectedTrack} 필요 학점을 1~200 사이 정수로 넣어 주세요.`);
      else {
        list = [...tracks.filter((t) => t.name !== detectedTrack), { name: detectedTrack!, credits: Number(c), area: detectedTrack === "심화전공" ? "전공선택" : "다중전공", evidence: "사용자가 직접 입력한 학점" }];
        chosen = detectedTrack!;
      }
    }
    onConfirm({ ...r, tracks: list, selected_track: chosen || null }, chosen || null);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>AI가 정리한 졸업요건 — 확인하고 고쳐 주세요</CardTitle>
        <p className="text-sm text-muted-foreground">
          각 요건 아래 회색 글씨가 안내 자료에서 찾은 근거 문장입니다. 근거와 숫자가 다르면 직접 고치세요. 수정한 내용은 AI 변환본과 따로
          저장됩니다.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {(shownNotes || warnings.length > 0) && (
          <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            {shownNotes && <p>이 형식에 담기지 않은 조건: {shownNotes}</p>}
            {warnings.map((w) => (
              <p key={w}>⚠️ {w}</p>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-1.5 rounded-md border p-3">
          <Label htmlFor="total">총 졸업 학점</Label>
          <Input id="total" inputMode="numeric" className="w-32" value={total} placeholder="없으면 비움" onChange={(e) => setTotal(e.target.value)} />
          <p className="text-xs text-muted-foreground">근거: {ai.total_evidence || "(안내 자료에서 찾지 못함)"}</p>
          <Label htmlFor="minGpa" className="mt-2">졸업 최저 평점</Label>
          <Input id="minGpa" inputMode="decimal" className="w-32" value={minGpa} placeholder="없으면 비움" onChange={(e) => setMinGpa(e.target.value)} />
          <p className="text-xs text-muted-foreground">
            {typeof ai.min_gpa === "number" ? `안내 자료에서 찾은 값: ${ai.min_gpa}` : "안내 자료에 없으면 학칙을 확인해 넣어 주세요 (예: 부산대 학칙 제56조 — 평점평균 2.0 이상)."}
          </p>
        </div>

        {areas.map((a) => (
          <div key={a.key} className="grid gap-3 rounded-md border p-3 sm:grid-cols-[140px_110px_1fr_auto] sm:items-end">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`area-${a.key}`}>영역</Label>
              <select id={`area-${a.key}`} className={SELECT} value={a.area} onChange={(e) => update(a.key, { area: e.target.value as Area })}>
                {AREAS.map((x) => (
                  <option key={x} value={x}>
                    {x}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`cr-${a.key}`}>필요 학점</Label>
              <Input id={`cr-${a.key}`} inputMode="numeric" value={a.credits} onChange={(e) => update(a.key, { credits: e.target.value })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`co-${a.key}`}>필수 과목 (쉼표로 구분)</Label>
              <Input id={`co-${a.key}`} value={a.courses} placeholder="없으면 비움" onChange={(e) => update(a.key, { courses: e.target.value })} />
            </div>
            <Button variant="ghost" size="sm" onClick={() => setAreas((xs) => xs.filter((x) => x.key !== a.key))}>
              삭제
            </Button>
            {a.components.length >= 2 && (
              <p className="text-xs sm:col-span-4">
                구성: {a.components.map((c) => `${c.label} ${c.credits}`).join(" + ")}
                {a.components.reduce((s, c) => s + c.credits, 0) !== Number(a.credits) && (
                  <span className="text-amber-700 dark:text-amber-300"> (필요 학점을 바꿔서 구성과 합이 다릅니다. 진단에는 필요 학점만 씁니다)</span>
                )}
              </p>
            )}
            <p className="text-xs text-muted-foreground sm:col-span-4">근거: {a.evidence || "(직접 추가한 요건)"}</p>
          </div>
        ))}

        {unused.length > 0 && (
          <Button
            variant="outline"
            size="sm"
            className="self-start"
            onClick={() => setAreas((xs) => [...xs, { key: nextKey++, area: unused[0], credits: "0", courses: "", evidence: "", components: [] }])}
          >
            + 영역 추가
          </Button>
        )}

        {(tracks.length > 0 || needCredits) && (
          <fieldset className="flex flex-col gap-2 rounded-md border border-sky-300 bg-sky-50/50 p-3 dark:border-sky-800 dark:bg-sky-950/30">
            <legend className="px-1 text-sm font-medium">전공 이수 방법</legend>
            <p className="text-xs text-muted-foreground">
              심화전공·복수전공·부전공·교직처럼 &ldquo;이 중 하나를 이수&rdquo;하는 요건입니다. 성적표의 이수 구분으로 정했고, 고른 것의 학점이 진단에 더해집니다.
            </p>
            {!initial && auto.inList && (
              <p className="text-xs font-medium text-sky-800 dark:text-sky-200">
                {auto.reason === "detected"
                  ? `성적표에 '${detectedTrack}' 과목이 있어 ${auto.name}으로 정했습니다.`
                  : `성적표에 부전공·복수전공·교직 과목이 없어 ${auto.name}으로 정했습니다(학칙 제51조).`}{" "}
                다르면 바꿔 주세요.
              </p>
            )}
            {needCredits && (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs font-medium text-sky-800 dark:text-sky-200">
                  성적표에 &lsquo;{detectedTrack}&rsquo; 과목이 있습니다. 안내 자료에서 {detectedTrack} 필요 학점을 찾지 못했으니 학점을 넣어 주세요. 비워 두면 진단에
                  넣지 않습니다.
                </p>
                <label className="flex items-center gap-2 text-sm">
                  <input type="radio" name="track" value={CUSTOM} checked={track === CUSTOM} onChange={() => setTrack(CUSTOM)} />
                  {detectedTrack}
                  <Input
                    aria-label={`${detectedTrack} 필요 학점`}
                    inputMode="numeric"
                    className="h-8 w-20"
                    placeholder="학점"
                    value={customCredits}
                    onChange={(e) => {
                      setCustomCredits(e.target.value);
                      setTrack(CUSTOM);
                      setError(null);
                    }}
                  />
                  <span className="text-xs text-muted-foreground">학점 · {detectedTrack === "심화전공" ? "전공선택에 더함" : "다중전공 영역으로 따로 진단"}</span>
                </label>
              </div>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              {[...tracks.map((t) => ({ v: t.name, label: `${t.name} ${t.credits}학점`, sub: t.area === "다중전공" ? "다중전공 영역으로 따로 진단" : `${t.area}에 더함` })), { v: "", label: "선택 안 함", sub: "진단에 넣지 않음" }].map((o) => (
                <label key={o.v || "none"} className="flex cursor-pointer items-start gap-2 text-sm">
                  <input type="radio" name="track" className="mt-1" value={o.v} checked={track === o.v} onChange={() => setTrack(o.v)} />
                  <span>
                    {o.label}
                    <span className="block text-xs text-muted-foreground">{o.sub}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button onClick={submit} disabled={!!busy}>
            {busy ?? "요건 확정하고 진단 보기"}
          </Button>
          <Button variant="outline" onClick={onBack} disabled={!!busy}>
            이전: 이수 내역
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
