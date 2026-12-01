"use client";

import { GPA_BINS } from "@/lib/stats";

/** 평점 분포 세로 막대 (단일 계열). 막대 ≤24px, 윗끝 4px 둥글게, 비율(%)만 표시 — 건수는 공개하지 않는다 */
export function GpaDistribution({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(...values, 1);
  return (
    <figure className="flex flex-col gap-1">
      <figcaption className="text-xs text-muted-foreground">평점 분포 (4.5 만점 환산, 비율)</figcaption>
      <div className="flex h-28 items-end gap-0.5 border-b border-border" role="img" aria-label={`${label} 평점 분포: ${GPA_BINS.map((b, i) => `${b.label} ${values[i]}%`).join(", ")}`}>
        {values.map((v, i) => (
          <div key={GPA_BINS[i].label} className="group relative flex h-full flex-1 flex-col items-center justify-end">
            <span className="mb-0.5 text-[11px] tabular-nums text-foreground">{v > 0 ? `${v}%` : ""}</span>
            <div
              className="w-full max-w-6 rounded-t-[4px] transition-opacity group-hover:opacity-80"
              style={{ height: `${(v / max) * 78}%`, minHeight: v > 0 ? 2 : 0, background: "var(--viz-series-1)" }}
            />
            <span className="pointer-events-none absolute -top-6 z-10 hidden whitespace-nowrap rounded bg-foreground px-1.5 py-0.5 text-[11px] text-background group-hover:block">
              {GPA_BINS[i].label}: {v}%
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-0.5">
        {GPA_BINS.map((b) => (
          <span key={b.label} className="flex-1 text-center text-[10px] leading-tight text-muted-foreground">
            {b.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
