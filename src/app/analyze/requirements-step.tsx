"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AREAS, type Area } from "@/lib/constants";
import type { Component, Requirements } from "@/lib/types";

interface AreaDraft {
  key: number;
  area: Area;
  credits: string;
  courses: string;
  evidence: string;
  components: Component[];
}

const SELECT = "h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm";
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
  const tracks = ai.tracks ?? [];
  const autoTrack = detectedTrack ? (tracks.find((t) => t.name === detectedTrack || t.name.includes(detectedTrack))?.name ?? "") : "";
  const [track, setTrack] = useState<string>(initial ? (initial.selected_track ?? "") : autoTrack);
  const unused = AREAS.filter((a) => !areas.some((x) => x.area === a));

  const update = (key: number, patch: Partial<AreaDraft>) => {
    setAreas((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
    setError(null);
  };

  function submit() {
    const r = fromDraft(total, minGpa, areas, ai);
    if (typeof r === "string") return setError(r);
    if (r.areas.length === 0 && r.total_credits === null) return setError("요건을 하나 이상 넣어 주세요.");
    onConfirm({ ...r, selected_track: track || null }, track || null);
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
        {(ai.notes || warnings.length > 0) && (
          <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            {ai.notes && <p>이 형식에 담기지 않은 조건: {ai.notes}</p>}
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

        {tracks.length > 0 && (
          <fieldset className="flex flex-col gap-2 rounded-md border border-sky-300 bg-sky-50/50 p-3 dark:border-sky-800 dark:bg-sky-950/30">
            <legend className="px-1 text-sm font-medium">전공 이수 방법 (하나 선택)</legend>
            <p className="text-xs text-muted-foreground">
              안내 자료에 &ldquo;이 중 하나를 이수&rdquo;로 적힌 요건입니다. 본인이 하는 것을 고르면 그 학점이 진단에 더해집니다.
            </p>
            {autoTrack && (
              <p className="text-xs font-medium text-sky-800 dark:text-sky-200">
                성적표에 &lsquo;{detectedTrack}&rsquo;로 표시되어 있어 미리 골랐습니다. 다르면 바꿔 주세요.
              </p>
            )}
            {detectedTrack && !autoTrack && (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                성적표에는 &lsquo;{detectedTrack}&rsquo;로 표시되어 있지만 안내 자료의 선택지에서 찾지 못했습니다. 직접 골라 주세요.
              </p>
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
