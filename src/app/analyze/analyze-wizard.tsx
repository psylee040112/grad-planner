"use client";

import { useState } from "react";
import { Disclaimer } from "@/components/disclaimer";
import { StepIndicator } from "./step-indicator";
import { InputForm } from "./input-form";
import type { AnalyzeInput } from "@/lib/input";

// 4-1: ① 입력 화면만 동작. ②~④는 4-2~4-4에서 서버 API와 함께 붙인다.
export function AnalyzeWizard() {
  const [submitted, setSubmitted] = useState<AnalyzeInput | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">분석하기</h1>
        <StepIndicator current={1} />
      </div>
      <Disclaimer />
      {submitted ? (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="font-medium">✅ 입력 확인 완료</p>
          <p className="text-sm text-muted-foreground">
            {submitted.school} · {submitted.major} · {submitted.admissionYear}학번 · 남은 {submitted.remainingSemesters}학기 ·
            학기당 최대 {submitted.maxCreditsPerSemester}학점 · 성적표 {submitted.transcript?.name} · 졸업요건{" "}
            {submitted.requirementsMode === "file" ? submitted.requirementsFile?.name : `텍스트 ${submitted.requirementsText.trim().length}자`} ·
            통계 동의 {submitted.statsConsent ? "예" : "아니오"}
          </p>
          <p className="text-sm text-muted-foreground">
            AI 분석 연결은 준비 중입니다. 파일은 아직 어디에도 전송되지 않았습니다.
          </p>
          <button type="button" className="self-start text-sm underline" onClick={() => setSubmitted(null)}>
            입력 다시 하기
          </button>
        </div>
      ) : (
        <InputForm onValid={setSubmitted} />
      )}
    </div>
  );
}
