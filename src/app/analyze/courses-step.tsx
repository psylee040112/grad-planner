"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TranscriptResponse } from "@/app/api/transcript/route";
import { AREAS, type Area } from "@/lib/constants";
import type { CourseStatus } from "@/lib/types";

const STATUS_STYLE: Record<CourseStatus, "default" | "secondary" | "destructive" | "outline"> = {
  반영: "default",
  "평점 제외(P)": "secondary",
  "제외(재수강 이전)": "outline",
  "제외(F)": "destructive",
  "제외(NP)": "destructive",
  "제외(판독 불가)": "destructive",
};

export function CoursesStep({
  data,
  areaEdits,
  onAreaChange,
  onNext,
  onRestart,
  nextHint,
}: {
  data: TranscriptResponse;
  areaEdits: Record<number, Area>;
  onAreaChange: (index: number, area: Area) => void;
  onNext?: () => void;
  onRestart: () => void;
  nextHint?: string;
}) {
  const editedCount = Object.entries(areaEdits).filter(([i, a]) => data.courses[Number(i)].area !== a).length;
  return (
    <Card>
      <CardHeader>
        <CardTitle>AI가 정리한 이수 내역</CardTitle>
        <p className="text-sm text-muted-foreground">
          성적표에서 읽어 낸 과목입니다. 재수강 과목은 마지막 성적만, F·NP·U는 이수 학점에서 빠집니다.
        </p>
        <p className="text-sm text-muted-foreground">
          <b className="text-foreground">영역이 틀렸으면 직접 고쳐 주세요.</b> 성적표의 이수 구분과 비교해 보세요. 고친 내용은 AI 결과와 따로 저장됩니다.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm">
          {editedCount > 0 && <Badge variant="outline" className="mr-2 border-amber-500">영역 {editedCount}건 수정함</Badge>}
          반영 학점 합계 <b>{data.earnedCredits}학점</b> · 평점 <b>{data.gpa?.toFixed(2) ?? "-"} / {data.gpaScale}</b> (
          {data.gpaSource === "printed" ? "성적표 인쇄값" : "계산값"}) · 과목 {data.courses.length}줄
          {data.detectedTrack && <> · 다중전공: <b>{data.detectedTrack}</b></>}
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
                  <td className="px-3 py-1">
                    <select
                      aria-label={`${c.name} 영역`}
                      className={`h-8 rounded-md border bg-transparent px-2 text-sm ${areaEdits[i] && areaEdits[i] !== c.area ? "border-amber-500 font-medium text-foreground" : "border-input"}`}
                      value={areaEdits[i] ?? c.area}
                      onChange={(e) => onAreaChange(i, e.target.value as Area)}
                    >
                      {AREAS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                          {a === c.area && areaEdits[i] && areaEdits[i] !== c.area ? " (AI)" : ""}
                        </option>
                      ))}
                    </select>
                  </td>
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
          재수강 가능 성적·성적 상한·횟수(부산대 학칙 제60조)는 학사 시스템에서 확인하세요. · 분석 번호 {data.analysisId}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onNext} disabled={!onNext}>
            다음: 졸업요건 확인
          </Button>
          <Button variant="outline" onClick={onRestart}>
            처음부터 다시 분석
          </Button>
        </div>
        {nextHint && <p className="text-xs text-muted-foreground">{nextHint}</p>}
      </CardContent>
    </Card>
  );
}
