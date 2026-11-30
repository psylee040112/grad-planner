import type { Metadata } from "next";

export const metadata: Metadata = { title: "학점 통계 · AI 졸업 설계 도우미" };

// 4-5단계에서 새로고침 버튼 + 집계 화면으로 교체한다.
export default function StatsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">학교별·학과별 학점 통계</h1>
      <p className="text-muted-foreground">준비 중입니다.</p>
    </div>
  );
}
