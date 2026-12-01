"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { StatsResponse } from "@/app/api/stats/route";
import type { GroupStats, Published } from "@/lib/stats";
import { GPA_BINS } from "@/lib/stats";
import { GpaDistribution } from "./gpa-distribution";

function Tiles({ s }: { s: GroupStats }) {
  const items = [
    ["건수", `${s.count}건`],
    ["평균 평점", `${s.avgGpa.toFixed(2)}`],
    ["평균 이수 학점", s.avgEarned === null ? "-" : `${s.avgEarned}`],
  ];
  return (
    <dl className="grid grid-cols-3 gap-2">
      {items.map(([k, v]) => (
        <div key={k} className="rounded-md bg-muted/60 px-3 py-2">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="text-lg font-semibold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Group({ g, small }: { g: Published; small?: boolean }) {
  if (g.hidden)
    return (
      <div className="flex items-center justify-between rounded-md border border-dashed px-3 py-2 text-sm">
        <span>{g.name}</span>
        <Badge variant="outline">표본 부족 (5건 미만)</Badge>
      </div>
    );
  return (
    <div className={`flex flex-col gap-3 ${small ? "rounded-md border p-3" : ""}`}>
      {small && <p className="font-medium">{g.name}</p>}
      <Tiles s={g.stats} />
      <GpaDistribution values={g.stats.distribution} label={g.name} />
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">표로 보기</summary>
        <table className="mt-1 w-full max-w-xs">
          <tbody>
            {GPA_BINS.map((b, i) => (
              <tr key={b.label}>
                <td>{b.label}</td>
                <td className="text-right tabular-nums">{g.stats.distribution[i]}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function StatsBoard() {
  const [data, setData] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 화면을 열 때가 아니라 버튼을 눌렀을 때만 불러온다. 실패해도 자동 재시도하지 않는다.
  async function load() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stats", { cache: "no-store" });
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setError("통계를 불러오지 못했습니다. 잠시 후 새로고침을 다시 눌러 주세요. (자동으로 다시 시도하지 않습니다)");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={load} disabled={loading}>
          {loading ? "불러오는 중…" : "새로고침"}
        </Button>
        <span className="text-sm text-muted-foreground">
          {data
            ? `마지막 업데이트: ${new Date(data.generatedAt).toLocaleString("ko-KR")} · 통계에 포함된 분석 ${data.totalIncluded}건`
            : "새로고침을 눌러 최신 통계를 불러오세요."}
        </span>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {data && <StatsView data={data} />}
    </div>
  );
}

function CollegeSection({ c }: { c: StatsResponse["schools"][number]["colleges"][number] }) {
  if (c.college.hidden) return <Group g={c.college} />;
  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <h3 className="text-base font-semibold">{c.college.name}</h3>
      <Group g={c.college} />
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">학과별</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {c.majors.map((m) => (
            <Group key={m.name} g={m} small />
          ))}
        </div>
      </div>
    </section>
  );
}

export function StatsView({ data }: { data: StatsResponse }) {
  const shown = data.schools.filter((s) => !s.school.hidden);
  const hidden = data.schools.filter((s) => s.school.hidden);
  return (
    <>
      {shown.length === 0 && <p className="text-sm text-muted-foreground">아직 공개할 수 있는 통계가 없습니다.</p>}
      {shown.map(({ school, colleges }) => (
        <Card key={school.name}>
          <CardHeader>
            <CardTitle>{school.name}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Group g={school} />
            <p className="text-sm font-medium">단과대학별</p>
            {colleges.filter((c) => !c.college.hidden).map((c) => (
              <CollegeSection key={c.college.name} c={c} />
            ))}
            {colleges.some((c) => c.college.hidden) && (
              <div className="grid gap-2 sm:grid-cols-2">
                {colleges.filter((c) => c.college.hidden).map((c) => (
                  <CollegeSection key={c.college.name} c={c} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ))}
      {hidden.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">표본이 적어 공개하지 않는 대학교</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {hidden.map(({ school }) => (
              <Group key={school.name} g={school} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}
