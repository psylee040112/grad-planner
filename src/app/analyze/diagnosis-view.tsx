"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Diagnosis } from "@/lib/types";

/** 총 부족 학점을 영역별로 나눠 "총 n학점 = 전공선택 a + 영역 무관 b"처럼 보여 준다 */
function breakdown(d: Diagnosis, track?: string | null) {
  const parts: { label: string; credits: number }[] = d.areas.filter((a) => a.shortfall > 0).map((a) => ({ label: a.area === "다중전공" && track ? track : a.area, credits: a.shortfall }));
  if (d.free_shortfall > 0) parts.push({ label: "영역 무관(일반선택 등)", credits: d.free_shortfall });
  return parts;
}

export function DiagnosisView({ d, notes, track }: { d: Diagnosis; notes?: string; track?: string | null }) {
  const parts = breakdown(d, track);
  const areaSum = d.areas.reduce((s, a) => s + a.shortfall, 0);
  const missing = d.areas.flatMap((a) => a.missing_courses.map((c) => ({ area: a.area, course: c })));
  // 이번 학기 수강 중 과목(이수 예정)을 입력했을 때만
  const wc = d.with_current;
  const after = wc?.diagnosis;
  const afterOf = (area: string) => after?.areas.find((x) => x.area === area);
  const inProgress = (area: string) => Math.round((wc?.courses.filter((c) => c.area === area).reduce((s, c) => s + c.credits, 0) ?? 0) * 10) / 10;
  const takingNow = (course: string) => !!after && !after.areas.some((a) => a.missing_courses.includes(course));
  const cols = wc ? ["영역", "필요 학점", "이수 학점", "부족 학점", "이수 예정", "반영 후 부족", "상태"] : ["영역", "필요 학점", "이수 학점", "부족 학점", "상태"];

  return (
    <Card>
      <CardHeader>
        <CardTitle>남은 졸업요건 진단</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!d.all_met && d.total.shortfall === 0 && d.areas.every((a) => a.met) && d.gpa && !d.gpa.met ? (
          <p className="rounded-md bg-destructive/10 px-3 py-2 font-medium text-destructive">
            학점 요건은 모두 채웠지만 평점이 졸업 최저 평점({d.gpa.min.toFixed(1)})에 못 미칩니다.
          </p>
        ) : d.all_met ? (
          <p className="rounded-md bg-emerald-50 px-3 py-2 font-medium text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
            입력한 요건 기준으로 모든 졸업요건을 충족했습니다.
          </p>
        ) : (
          <div className="flex flex-col gap-2 rounded-md bg-muted px-3 py-3">
            {d.total.required !== null ? (
              <p className="text-base font-semibold">
                총 {d.total.shortfall}학점이 더 필요합니다{" "}
                <span className="text-sm font-normal text-muted-foreground">
                  (이수 {d.total.earned} / 필요 {d.total.required})
                </span>
              </p>
            ) : (
              <p className="text-base font-semibold">영역별로 {areaSum}학점이 더 필요합니다</p>
            )}
            {parts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-sm">
                {parts.map((p, i) => (
                  <span key={p.label} className="flex items-center gap-1.5">
                    {i > 0 && <span className="text-muted-foreground">+</span>}
                    <Badge variant={p.label.startsWith("영역 무관") ? "outline" : "destructive"}>
                      {p.label} {p.credits}
                    </Badge>
                  </span>
                ))}
              </div>
            )}
            {d.total.required !== null && areaSum > d.total.shortfall && (
              <p className="text-xs text-muted-foreground">
                영역별 부족 학점 합({areaSum})이 총 부족 학점보다 큽니다. 총 학점은 채웠어도 영역 요건은 따로 채워야 합니다.
              </p>
            )}
            {d.free_shortfall > 0 && (
              <p className="text-xs text-muted-foreground">
                영역 무관 {d.free_shortfall}학점: 영역 요건을 모두 채워도 총 졸업 학점에 모자라는 만큼입니다. 어느 영역 과목으로 채워도 됩니다.
              </p>
            )}
            {wc && after && (
              <p className="text-sm">
                이번 학기 수강 중인 <b>{wc.credits}학점</b>을 모두 이수하면{" "}
                {after.all_met ? (
                  <b className="text-emerald-700 dark:text-emerald-300">입력한 요건을 모두 충족합니다.</b>
                ) : after.total.required !== null ? (
                  <>
                    <b>{after.total.shortfall}학점</b>이 남습니다.
                  </>
                ) : (
                  <>
                    영역별로 <b>{after.areas.reduce((s, a) => s + a.shortfall, 0)}학점</b>이 남습니다.
                  </>
                )}
              </p>
            )}
          </div>
        )}

        <div className="overflow-x-auto rounded-md border">
          <table className={`w-full text-sm ${wc ? "min-w-[640px]" : "min-w-[480px]"}`}>
            <thead className="bg-muted text-left">
              <tr>
                {cols.map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.areas.flatMap((a) => [
                <tr key={a.area} className="border-t">
                  <td className="px-3 py-1.5">{a.area === "다중전공" && track ? `다중전공 (${track})` : a.area}</td>
                  <td className="px-3 py-1.5">{a.required}</td>
                  <td className="px-3 py-1.5">{a.earned}</td>
                  <td className={`px-3 py-1.5 ${a.shortfall > 0 ? "font-semibold text-destructive" : ""}`}>{a.shortfall}</td>
                  {wc && (
                    <>
                      <td className="px-3 py-1.5 text-sky-700 dark:text-sky-300">{inProgress(a.area) ? `+${inProgress(a.area)}` : "-"}</td>
                      <td className={`px-3 py-1.5 ${(afterOf(a.area)?.shortfall ?? 0) > 0 ? "font-semibold text-destructive" : ""}`}>{afterOf(a.area)?.shortfall ?? "-"}</td>
                    </>
                  )}
                  <td className="px-3 py-1.5">
                    {a.met ? (
                      <Badge className="bg-emerald-600 text-white">충족</Badge>
                    ) : afterOf(a.area)?.met ? (
                      <Badge className="bg-sky-600 text-white">이수 예정 충족</Badge>
                    ) : (
                      <Badge variant="destructive">{a.missing_courses.length && !a.shortfall ? "필수 과목 미이수" : "부족"}</Badge>
                    )}
                  </td>
                </tr>,
                ...(a.components ?? []).map((c) => (
                  <tr key={a.area + c.label} className="text-xs text-muted-foreground">
                    <td className="py-1 pl-7 pr-3">└ {c.label}</td>
                    <td className="px-3 py-1">{c.required}</td>
                    <td className="px-3 py-1">{c.earned}</td>
                    <td className={`px-3 py-1 ${c.shortfall > 0 ? "text-destructive" : ""}`}>{c.shortfall}</td>
                    {wc && (
                      <>
                        <td className="px-3 py-1" />
                        <td className="px-3 py-1" />
                      </>
                    )}
                    <td className="px-3 py-1">{c.shortfall === 0 ? "충족" : "부족"}</td>
                  </tr>
                )),
              ])}
              {d.total.required !== null && (
                <tr className="border-t bg-muted/50 font-medium">
                  <td className="px-3 py-1.5">총 졸업 학점</td>
                  <td className="px-3 py-1.5">{d.total.required}</td>
                  <td className="px-3 py-1.5">{d.total.earned}</td>
                  <td className={`px-3 py-1.5 ${d.total.shortfall > 0 ? "text-destructive" : ""}`}>{d.total.shortfall}</td>
                  {wc && after && (
                    <>
                      <td className="px-3 py-1.5 text-sky-700 dark:text-sky-300">+{wc.credits}</td>
                      <td className={`px-3 py-1.5 ${after.total.shortfall > 0 ? "text-destructive" : ""}`}>{after.total.shortfall}</td>
                    </>
                  )}
                  <td className="px-3 py-1.5">
                    {d.total.met ? (
                      <Badge className="bg-emerald-600 text-white">충족</Badge>
                    ) : after?.total.met ? (
                      <Badge className="bg-sky-600 text-white">이수 예정 충족</Badge>
                    ) : (
                      <Badge variant="destructive">부족</Badge>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {d.gpa && (
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">졸업 최저 평점</span>
            <span className="tabular-nums">
              {d.gpa.value?.toFixed(2) ?? "?"} / 최저 {d.gpa.min.toFixed(1)}
            </span>
            {d.gpa.met ? <Badge className="bg-emerald-600 text-white">충족</Badge> : <Badge variant="destructive">미달</Badge>}
          </p>
        )}

        {wc && (
          <div className="text-sm">
            <p className="font-medium">
              이번 학기 수강 중 <span className="font-normal text-muted-foreground">(이수 예정 {wc.credits}학점 — 이수 학점·평점에는 넣지 않았습니다)</span>
            </p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {wc.courses.map((c, i) => (
                <li key={i}>
                  <Badge variant="outline" className="border-sky-300 text-sky-800 dark:border-sky-700 dark:text-sky-200">
                    {c.name} · {c.area} {c.credits}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
        {missing.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">아직 듣지 않은 필수 과목</p>
            <ul className="mt-1 list-disc pl-5 text-muted-foreground">
              {missing.map((m) => (
                <li key={m.area + m.course}>
                  {m.course} <span className="text-xs">({m.area})</span>
                  {takingNow(m.course) && <span className="ml-1 text-xs text-sky-700 dark:text-sky-300">— 이번 학기 수강 중(이수 예정)</span>}
                </li>
              ))}
            </ul>
          </div>
        )}
        {track && (
          <p className="text-sm text-muted-foreground">
            전공 이수 방법: <b className="text-foreground">{track}</b> — {track === "심화전공" ? "전공선택에 더해 └ 심화전공 줄로 따로 보여 드립니다." : "다중전공 줄에서 따로 보여 드립니다."}
          </p>
        )}
        {notes && (
          <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            <b>이 진단에 반영되지 않은 조건:</b> {notes}
            {d.free_shortfall > 0 && /\d+\s*학점|\(\d+\)/.test(notes) && " 위 '영역 무관' 학점에 이 조건이 들어 있을 수 있으니, ③단계에서 전공 이수 방법을 고르거나 해당 영역의 필요 학점을 직접 늘려 주세요."}
          </p>
        )}
        {d.areas.some((a) => a.area === "교양선택") && (
          <p className="rounded-md border px-3 py-2 text-xs text-muted-foreground">
            ℹ️ 교양선택은 학교에 따라 <b>영역별 분포 조건</b>(예: 부산대 2021~2025 교육과정 — 효원브릿지를 뺀 7개 영역 중 5개 영역 이상에서 각 1과목)이 있습니다.
            성적표에는 영역이 표시되지 않아 이 조건은 자동으로 확인하지 않으니, 학생지원시스템의 졸업사정(교양 영역별 이수 현황)에서 확인하세요.
          </p>
        )}
        {d.warnings.map((w) => (
          <p key={w} className="text-sm text-amber-700 dark:text-amber-300">
            ⚠️ {w}
          </p>
        ))}
      </CardContent>
    </Card>
  );
}
