"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PlanResponse } from "@/app/api/plan/route";

export function PlanView({ data, maxCredits, busy, onRegenerate }: { data: PlanResponse; maxCredits: number; busy: string | null; onRegenerate: () => void }) {
  const { plan, check } = data;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          학기별 수강 계획 초안
          {check.valid ? <Badge className="bg-emerald-600 text-white">검증 통과</Badge> : <Badge variant="destructive">검증 실패</Badge>}
        </CardTitle>
        <p className="text-sm text-muted-foreground">
          1학기는 지금 다니는 이번 학기입니다. 이번 학기는 입력한 수강 과목으로만 채우고, AI는 다음 학기부터 계획합니다. 서버가 규칙(이번 학기는
          입력한 과목만, 다음 학기부터 학기당 최대 {maxCredits}학점, 영역별 부족 학점 충족)으로 검사했습니다. 구체적인 과목은 학과 개설 과목을 보고
          고르세요.
        </p>
        <p className="text-xs text-muted-foreground">
          모든 학기에 같은 최대 학점을 적용했습니다. 평점 3.80 이상 가산(+3)이나 이월(최대 2학점)로 학기마다 한도가 달라지면 계획을 조정하세요.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {check.errors.length > 0 && (
          <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            <p className="font-medium">이 초안은 규칙을 지키지 못했습니다. 다시 만들어 주세요.</p>
            <ul className="mt-1 list-disc pl-5">
              {check.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}
        {check.warnings.map((w) => (
          <p key={w} className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            ⚠️ {w}
          </p>
        ))}
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-muted text-left">
              <tr>
                {["학기", "영역별 학점", "과목 (이번 학기: 수강 중 / 이후: 추천 필수 과목)", "합계", "메모"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {plan.semesters.map((s) => (
                <tr key={s.index} className={`border-t align-top ${s.current ? "bg-sky-50/60 dark:bg-sky-950/30" : ""}`}>
                  <td className="whitespace-nowrap px-3 py-2">
                    {s.index}학기
                    {s.current && (
                      <span className="block text-xs text-sky-700 dark:text-sky-300">{s.current === "entered" ? "이번 학기(수강 중)" : "이번 학기(수강 중 과목 미입력)"}</span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {s.items.filter((it) => it.credits > 0).map((it) => (
                        <Badge key={it.area} variant="outline">
                          {it.area} {it.credits}
                        </Badge>
                      ))}
                      {s.items.every((it) => it.credits === 0) && <span className="text-muted-foreground">-</span>}
                    </div>
                  </td>
                  <td className="px-3 py-2">{s.items.flatMap((it) => it.suggested_courses).join(", ") || "-"}</td>
                  <td className={`whitespace-nowrap px-3 py-2 font-medium ${!s.current && s.total_credits > maxCredits ? "text-destructive" : ""}`}>
                    {s.current === "missing" ? "-" : s.current ? `${s.total_credits}` : `${s.total_credits} / ${maxCredits}`}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{s.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {plan.summary && <p className="text-sm">{plan.summary}</p>}
        <Button variant="outline" size="sm" className="self-start" onClick={onRegenerate} disabled={!!busy}>
          {busy ?? "다시 만들기"}
        </Button>
      </CardContent>
    </Card>
  );
}
