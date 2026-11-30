"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Disclaimer } from "@/components/disclaimer";
import type { TranscriptResponse } from "@/app/api/transcript/route";
import type { AnalyzeInput } from "@/lib/input";
import { StepIndicator } from "./step-indicator";
import { InputForm } from "./input-form";
import { CoursesStep } from "./courses-step";
import { ApiCallError, postApi } from "./api-client";

type Stage = "input" | "courses";

export function AnalyzeWizard() {
  const [stage, setStage] = useState<Stage>("input");
  const [input, setInput] = useState<AnalyzeInput | null>(null);
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; retry: () => void } | null>(null);

  async function extract(v: AnalyzeInput) {
    setInput(v);
    setError(null);
    setBusy("성적표를 읽는 중… (최대 1분)");
    const fd = new FormData();
    fd.set("school", v.school);
    fd.set("major", v.major);
    fd.set("admissionYear", v.admissionYear);
    fd.set("remainingSemesters", v.remainingSemesters);
    fd.set("maxCreditsPerSemester", v.maxCreditsPerSemester);
    fd.set("statsConsent", String(v.statsConsent));
    fd.set("transcript", v.transcript!);
    try {
      const res = await postApi<TranscriptResponse>("/api/transcript", fd);
      setTranscript(res);
      setStage("courses");
    } catch (e) {
      const message = e instanceof ApiCallError ? e.message : "처리 중 문제가 생겼습니다.";
      setError({ message, retry: () => extract(v) });
    } finally {
      setBusy(null);
    }
  }

  function restart() {
    setStage("input");
    setTranscript(null);
    setError(null);
  }

  const step = stage === "input" ? 1 : 2;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">분석하기</h1>
        <StepIndicator current={step} />
      </div>
      <Disclaimer />

      {error && (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-col gap-2">
            <span>{error.message}</span>
            <span className="text-xs">자동으로 다시 시도하지 않습니다.</span>
            <Button size="sm" variant="outline" className="self-start" onClick={error.retry} disabled={!!busy}>
              다시 시도
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {stage === "input" && <InputForm initial={input} busy={busy} onValid={extract} />}
      {stage === "courses" && transcript && <CoursesStep data={transcript} onRestart={restart} />}
    </div>
  );
}
