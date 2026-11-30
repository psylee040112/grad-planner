"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TranscriptResponse } from "@/app/api/transcript/route";
import type { CourseStatus } from "@/lib/types";

const STATUS_STYLE: Record<CourseStatus, "default" | "secondary" | "destructive" | "outline"> = {
  반영: "default",
  "평점 제외(P)": "secondary",
  "제외(재수강 이전)": "outline",
  "제외(F)": "destructive",
  "제외(NP)": "destructive",
  "제외(판독 불가)": "destructive",
};

export function CoursesStep({ data, onNext, onRestart }: { data: TranscriptResponse; onNext?: () => void; onRestart: () => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI가 정리한 이수 내역</CardTitle>
        <p className="text-sm text-muted-foreground">
          성적표에서 읽어 낸 과목입니다. 재수강 과목은 마지막 성적만, F·NP·U는 이수 학점에서 빠집니다.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm">
          반영 학점 합계 <b>{data.earnedCredits}학점</b> · 평점 <b>{data.gpa?.toFixed(2) ?? "-"} / {data.gpaScale}</b> (
          {data.gpaSource === "printed" ? "성적표 인쇄값" : "계산값"}) · 과목 {data.courses.length}줄
        </p>
        {data.warnings.length > 0 && (
          <ul className="list-disc rounded-md bg-amber-50 py-2 pl-8 pr-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">
            {data.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-muted text-left">
              <tr>
                {["학기", "과목명", "학점", "이수 구분(성적표)", "영역", "성적", "반영"].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.courses.map((c, i) => (
                <tr key={i} className={`border-t ${c.status === "반영" ? "" : "text-muted-foreground"}`}>
                  <td className="px-3 py-1.5">{c.term || "-"}</td>
                  <td className="px-3 py-1.5">{c.name}</td>
                  <td className="px-3 py-1.5">{c.credits}</td>
                  <td className="px-3 py-1.5">{c.raw_category || "-"}</td>
                  <td className="px-3 py-1.5">{c.area}</td>
                  <td className="px-3 py-1.5">{c.grade || "?"}</td>
                  <td className="px-3 py-1.5">
                    <Badge variant={STATUS_STYLE[c.status]}>{c.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">
          재수강 가능 횟수·성적 상한 등 학교별 규정은 학사 시스템에서 확인하세요. · 분석 번호 {data.analysisId}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onNext} disabled={!onNext}>
            다음: 졸업요건 확인
          </Button>
          <Button variant="outline" onClick={onRestart}>
            처음부터 다시 분석
          </Button>
        </div>
        {!onNext && <p className="text-xs text-muted-foreground">졸업요건 확인 단계는 준비 중입니다.</p>}
      </CardContent>
    </Card>
  );
}
