"use client";

import { useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Disclaimer } from "@/components/disclaimer";
import type { TranscriptResponse } from "@/app/api/transcript/route";
import type { RequirementsResponse } from "@/app/api/requirements/route";
import type { ConfirmResponse } from "@/app/api/requirements/confirm/route";
import type { Area } from "@/lib/constants";
import type { AnalyzeInput } from "@/lib/input";
import type { Requirements } from "@/lib/types";
import { StepIndicator } from "./step-indicator";
import { InputForm } from "./input-form";
import { CoursesStep } from "./courses-step";
import { RequirementsStep } from "./requirements-step";
import { ApiCallError, postApi } from "./api-client";

type Stage = "input" | "courses" | "requirements" | "confirmed";
const STEP_OF: Record<Stage, 1 | 2 | 3 | 4> = { input: 1, courses: 2, requirements: 3, confirmed: 4 };

export function AnalyzeWizard() {
  const [stage, setStage] = useState<Stage>("input");
  const [input, setInput] = useState<AnalyzeInput | null>(null);
  const [transcript, setTranscript] = useState<TranscriptResponse | null>(null);
  const [areaEdits, setAreaEdits] = useState<Record<number, Area>>({});
  const [reqs, setReqs] = useState<RequirementsResponse | null>(null);
  const [confirmed, setConfirmed] = useState<ConfirmResponse | null>(null);
  const [lastConfirmed, setLastConfirmed] = useState<Requirements | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; retry: () => void } | null>(null);

  const showError = (e: unknown, retry: () => void) =>
    setError({ message: e instanceof ApiCallError ? e.message : "처리 중 문제가 생겼습니다.", retry });

  async function extract(v: AnalyzeInput) {
    setInput(v);
    setError(null);
    setBusy("성적표를 읽는 중… (최대 1분)");
    const fd = new FormData();
    for (const k of ["school", "major", "admissionYear", "remainingSemesters", "maxCreditsPerSemester"] as const) fd.set(k, v[k]);
    fd.set("statsConsent", String(v.statsConsent));
    fd.set("transcript", v.transcript!);
    try {
      const res = await postApi<TranscriptResponse>("/api/transcript", fd);
      setTranscript(res);
      setAreaEdits({});
      setReqs(null);
      setLastConfirmed(null);
      setStage("courses");
      await convert(res.recordId, v);
    } catch (e) {
      showError(e, () => extract(v));
    } finally {
      setBusy(null);
    }
  }

  // 성적표 추출이 끝나면 이어서 졸업요건 변환. 실패하면 이 단계만 다시 시도한다(자동 재시도 없음).
  async function convert(recordId: string, v: AnalyzeInput) {
    setError(null);
    setBusy("졸업요건을 정리하는 중… (최대 1분)");
    const fd = new FormData();
    fd.set("recordId", recordId);
    fd.set("mode", v.requirementsMode);
    if (v.requirementsMode === "file") fd.set("file", v.requirementsFile!);
    else fd.set("text", v.requirementsText);
    try {
      setReqs(await postApi<RequirementsResponse>("/api/requirements", fd));
    } catch (e) {
      showError(e, () => convert(recordId, v));
    } finally {
      setBusy(null);
    }
  }

  async function confirm(r: Requirements) {
    if (!transcript) return;
    setError(null);
    setBusy("진단하는 중…");
    setLastConfirmed(r);
    const courseAreaEdits = Object.entries(areaEdits)
      .filter(([i, a]) => transcript.courses[Number(i)].area !== a)
      .map(([i, area]) => ({ index: Number(i), area }));
    try {
      setConfirmed(await postApi<ConfirmResponse>("/api/requirements/confirm", { recordId: transcript.recordId, requirements: r, courseAreaEdits }));
      setStage("confirmed");
    } catch (e) {
      showError(e, () => confirm(r));
    } finally {
      setBusy(null);
    }
  }

  function restart() {
    setStage("input");
    setTranscript(null);
    setReqs(null);
    setConfirmed(null);
    setAreaEdits({});
    setError(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">분석하기</h1>
        <StepIndicator current={STEP_OF[stage]} />
      </div>
      <Disclaimer />

      {busy && stage !== "input" && <p className="text-sm text-muted-foreground" role="status">⏳ {busy}</p>}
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
      {stage === "courses" && transcript && (
        <CoursesStep
          data={transcript}
          areaEdits={areaEdits}
          onAreaChange={(i, a) => setAreaEdits((m) => ({ ...m, [i]: a }))}
          onNext={reqs && !busy ? () => setStage("requirements") : undefined}
          nextHint={reqs ? undefined : busy ? "졸업요건을 정리하고 있습니다…" : "졸업요건 정리가 끝나야 다음으로 갈 수 있습니다."}
          onRestart={restart}
        />
      )}
      {stage === "requirements" && reqs && (
        <RequirementsStep ai={reqs.requirements} initial={lastConfirmed} warnings={reqs.warnings} busy={busy} onBack={() => setStage("courses")} onConfirm={confirm} />
      )}
      {stage === "confirmed" && confirmed && (
        <Card>
          <CardContent className="flex flex-col gap-2 pt-6 text-sm">
            <p className="font-medium">✅ 요건을 확정했습니다.</p>
            <p className="text-muted-foreground">
              요건 수정 {confirmed.requirementsEdited ? "있음" : "없음"} · 과목 영역 수정 {confirmed.coursesEdited ? "있음" : "없음"} · 총 부족{" "}
              {confirmed.diagnosis.total.shortfall}학점
            </p>
            <p className="text-muted-foreground">진단·수강 계획 화면은 준비 중입니다.</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setStage("requirements")}>
                이전: 요건 다시 고치기
              </Button>
              <Button variant="outline" size="sm" onClick={restart}>
                처음부터 다시 분석
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
