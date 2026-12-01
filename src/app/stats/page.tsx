import type { Metadata } from "next";
import { StatsBoard } from "./stats-board";

export const metadata: Metadata = { title: "학점 통계 · AI 졸업 설계 도우미" };

export default function StatsPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-bold">대학교·단과대학·학과별 학점 통계</h1>
      <p className="text-sm text-muted-foreground">
        통계 제공에 동의한 분석만 익명으로 모은 값입니다. 평점은 4.5 만점으로 환산한 근사치입니다. 지금은 부산대학교만 집계합니다. 동의 건이 5건 미만인 대학교·단과대학·학과는 &lsquo;표본 부족&rsquo;으로만 표시하고 수치는 공개하지
        않으며, 다른 숫자에서 빼서 소수 인원을 짐작할 수 있는 경우에도 해당 학과를 숨깁니다.
      </p>
      <StatsBoard />
    </div>
  );
}
