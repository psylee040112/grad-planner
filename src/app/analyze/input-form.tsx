"use client";

import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ACCEPT_ATTR, AREAS, AREA_LABEL, LIMITS, type Area } from "@/lib/constants";
import { validateAnalyzeInput, type AnalyzeInput, type CurrentCourseRow, type FieldErrors, type RequirementsMode } from "@/lib/input";
import { CUSTOM, DEFAULT_UNIVERSITY, UNIVERSITIES, collegesOf, majorOptions } from "@/lib/departments";

const SELECT_CLASS =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

const noopSubscribe = () => () => {};
const getYear = () => new Date().getFullYear();

function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function InputForm({ initial, busy, onValid }: { initial?: AnalyzeInput | null; busy?: string | null; onValid: (v: AnalyzeInput) => void }) {
  // 프리렌더(서버)에서는 null, 브라우저에서만 올해 연도를 읽는다 (cacheComponents: 렌더 중 new Date() 금지).
  const currentYear = useSyncExternalStore(noopSubscribe, getYear, () => null);
  const years = useMemo(
    () => (currentYear ? Array.from({ length: currentYear - LIMITS.admissionYearMin + 1 }, (_, i) => String(currentYear - i)) : []),
    [currentYear],
  );

  const [v, setV] = useState<AnalyzeInput>(initial ?? {
    school: DEFAULT_UNIVERSITY,
    college: "",
    major: "",
    majorCustom: "",
    admissionYear: "",
    remainingSemesters: "",
    maxCreditsPerSemester: String(LIMITS.maxCreditsDefault),
    transcript: null,
    currentCourses: [],
    requirementsMode: "file",
    requirementsFile: null,
    requirementsText: "",
    statsConsent: false,
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  const set = <K extends keyof AnalyzeInput>(k: K, val: AnalyzeInput[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setErrors((p) => ({ ...p, [k]: undefined }));
  };
  const inv = (k: keyof AnalyzeInput) => (errors[k] ? { "aria-invalid": true, "aria-describedby": `${k}-error` } : {});

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const found = validateAnalyzeInput(v, currentYear ?? new Date().getFullYear());
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(first)?.focus();
      return;
    }
    onValid(v);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>기본 정보</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Field id="school" label="대학교" hint={UNIVERSITIES.length === 1 ? "지금은 부산대학교만 지원합니다" : undefined} error={errors.school}>
            <select
              id="school"
              className={SELECT_CLASS}
              value={v.school}
              onChange={(e) => {
                setV((p) => ({ ...p, school: e.target.value, college: "", major: "", majorCustom: "" }));
                setErrors((p) => ({ ...p, school: undefined, college: undefined, major: undefined, majorCustom: undefined }));
              }}
              {...inv("school")}
            >
              {UNIVERSITIES.length > 1 && <option value="">선택</option>}
              {UNIVERSITIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </Field>
          <Field id="college" label="단과대학" error={errors.college}>
            <select
              id="college"
              className={SELECT_CLASS}
              value={v.college}
              disabled={!v.school}
              onChange={(e) => {
                setV((p) => ({ ...p, college: e.target.value, major: "", majorCustom: "" }));
                setErrors((p) => ({ ...p, college: undefined, major: undefined, majorCustom: undefined }));
              }}
              {...inv("college")}
            >
              <option value="">선택</option>
              {collegesOf(v.school).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
          <Field id="major" label="학과(부)" hint={v.college ? "목록에 없으면 맨 아래 '기타(직접 입력)'" : "단과대학을 먼저 고르세요"} error={errors.major}>
            <select id="major" className={SELECT_CLASS} value={v.major} disabled={!v.college} onChange={(e) => set("major", e.target.value)} {...inv("major")}>
              <option value="">{v.college ? "선택" : "단과대학을 먼저 고르세요"}</option>
              {majorOptions(v.school, v.college).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
              {v.college && <option value={CUSTOM}>기타(직접 입력)</option>}
            </select>
          </Field>
          {v.major === CUSTOM && (
            <Field id="majorCustom" label="학과명 직접 입력" hint="예: ○○학과" error={errors.majorCustom}>
              <Input id="majorCustom" placeholder="예: ○○학과" value={v.majorCustom} maxLength={40} onChange={(e) => set("majorCustom", e.target.value)} {...inv("majorCustom")} />
            </Field>
          )}
          <Field id="admissionYear" label="입학년도" error={errors.admissionYear}>
            <select id="admissionYear" className={SELECT_CLASS} value={v.admissionYear} onChange={(e) => set("admissionYear", e.target.value)} {...inv("admissionYear")}>
              <option value="">선택</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </Field>
          <Field
            id="remainingSemesters"
            label="남은 학기 수 (이번 학기 포함)"
            hint="지금 다니는 학기도 세어 주세요. 예: 3학년 2학기 재학 중이면 3, 초과학기(9학기째) 재학 중이면 졸업까지 남은 학기 수(보통 1). 5·6년제 학과(건축학과·의과대학·약학대학)는 더 클 수 있습니다. (1~12)"
            error={errors.remainingSemesters}
          >
            <Input id="remainingSemesters" type="number" inputMode="numeric" min={LIMITS.remainingMin} max={LIMITS.remainingMax} step={1} value={v.remainingSemesters} onChange={(e) => set("remainingSemesters", e.target.value)} {...inv("remainingSemesters")} />
          </Field>
          <Field
            id="maxCreditsPerSemester"
            label="학기당 최대 수강 학점"
            hint="기본 19학점(졸업학점 133 이상 단과대학은 21). 직전 학기 18학점 이상·평점 3.80 이상이면 +3, 이월은 최대 2학점(합계 24 이내). 학생지원시스템에서 본인 신청 가능 학점을 확인해 넣으세요. (교육과정 편성 및 운영규정 제26조)"
            error={errors.maxCreditsPerSemester}
          >
            <Input id="maxCreditsPerSemester" type="number" inputMode="numeric" min={9} max={24} step={1} value={v.maxCreditsPerSemester} onChange={(e) => set("maxCreditsPerSemester", e.target.value)} {...inv("maxCreditsPerSemester")} />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>자료</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <Field id="transcript" label="성적표" hint="PDF·PNG·JPG, 4MB 이하" error={errors.transcript}>
            <Input id="transcript" type="file" accept={ACCEPT_ATTR} onChange={(e) => set("transcript", e.target.files?.[0] ?? null)} {...inv("transcript")} />
            <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
              성적표의 <b>이름·학번은 가리고</b> 올려 주시면 더 안전합니다. 가리지 않아도 AI가 추출하지 않으며 저장하지도 않습니다.
            </p>
          </Field>

          <div className="flex flex-col gap-1.5">
            <Label>학과 졸업요건 안내 자료</Label>
            <Tabs value={v.requirementsMode} onValueChange={(m) => set("requirementsMode", m as RequirementsMode)}>
              <TabsList>
                <TabsTrigger value="file">파일 올리기</TabsTrigger>
                <TabsTrigger value="text">텍스트 붙여넣기</TabsTrigger>
              </TabsList>
              <TabsContent value="file" className="flex flex-col gap-1.5 pt-2">
                <Input id="requirementsFile" type="file" accept={ACCEPT_ATTR} aria-label="졸업요건 파일" onChange={(e) => set("requirementsFile", e.target.files?.[0] ?? null)} {...inv("requirementsFile")} />
                {errors.requirementsFile ? (
                  <p id="requirementsFile-error" className="text-sm text-destructive" role="alert">{errors.requirementsFile}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">PDF·PNG·JPG, 4MB 이하</p>
                )}
              </TabsContent>
              <TabsContent value="text" className="flex flex-col gap-1.5 pt-2">
                <Textarea id="requirementsText" aria-label="졸업요건 텍스트" rows={8} placeholder="학과 홈페이지의 졸업요건 안내 내용을 붙여 넣으세요." value={v.requirementsText} onChange={(e) => set("requirementsText", e.target.value)} {...inv("requirementsText")} />
                <div className="flex justify-between text-xs">
                  {errors.requirementsText ? (
                    <p id="requirementsText-error" className="text-sm text-destructive" role="alert">{errors.requirementsText}</p>
                  ) : (
                    <span className="text-muted-foreground">20,000자 이하</span>
                  )}
                  <span className={v.requirementsText.trim().length > LIMITS.requirementsTextMax ? "text-destructive" : "text-muted-foreground"}>
                    {v.requirementsText.trim().length.toLocaleString()}자
                  </span>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        </CardContent>
      </Card>

      <CurrentCoursesCard rows={v.currentCourses} error={errors.currentCourses} onChange={(rows) => set("currentCourses", rows)} />

      <Card>
        <CardContent className="flex items-start gap-3 pt-6">
          <Checkbox id="statsConsent" checked={v.statsConsent} onCheckedChange={(c) => set("statsConsent", c === true)} className="mt-0.5" />
          <div className="flex flex-col gap-1">
            <Label htmlFor="statsConsent">학점 통계 제공에 동의합니다 (선택)</Label>
            <p className="text-xs text-muted-foreground">
              단과대학·학과·입학년도·평점·이수 학점을 <b>익명으로</b> 학점 통계에 포함하는 데 동의합니다. 같은 단과대학·학과의 동의 건이
              5건 미만이면 공개하지 않습니다. 동의하지 않아도 모든 기능을 이용할 수 있습니다.
            </p>
          </div>
        </CardContent>
      </Card>

      <Button type="submit" size="lg" className="self-start" disabled={!!busy}>
        {busy ?? "분석 시작"}
      </Button>
    </form>
  );
}

/** 이번 학기 수강 중인 과목 (선택) — 성적증명서에는 아직 나오지 않는 과목 */
function CurrentCoursesCard({ rows, error, onChange }: { rows: CurrentCourseRow[]; error?: string; onChange: (rows: CurrentCourseRow[]) => void }) {
  const update = (i: number, patch: Partial<CurrentCourseRow>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const total = rows.reduce((s, r) => s + (Number(r.credits) || 0), 0);
  return (
    <Card>
      <CardHeader>
        <CardTitle>이번 학기 수강 중인 과목 (선택)</CardTitle>
        <p className="text-sm text-muted-foreground">
          지금 듣고 있는 과목은 성적증명서에 나오지 않습니다. 넣어 주시면 진단에서 <b>이수 예정</b>으로 따로 보여 드리고, 수강 계획은 이 과목을
          이수했다고 보고 다음 학기부터 만듭니다. 비워 두어도 진행할 수 있습니다.
        </p>
      </CardHeader>
      <CardContent className="flex flex-col gap-3" id="currentCourses" tabIndex={-1}>
        {rows.length > 0 && (
          <div className="flex flex-col gap-2">
            <div className="hidden grid-cols-[1fr_6rem_12rem_auto] gap-2 text-xs text-muted-foreground sm:grid">
              <span>과목명</span>
              <span>학점</span>
              <span>영역</span>
              <span className="w-12" />
            </div>
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_5rem] gap-2 sm:grid-cols-[1fr_6rem_12rem_auto]">
                <Input aria-label={`${i + 1}번째 과목명`} placeholder="과목명" maxLength={40} value={r.name} onChange={(e) => update(i, { name: e.target.value })} />
                <Input
                  aria-label={`${i + 1}번째 학점`}
                  type="number"
                  inputMode="decimal"
                  min={0.5}
                  max={LIMITS.currentCourseCreditsMax}
                  step={0.5}
                  placeholder="학점"
                  value={r.credits}
                  onChange={(e) => update(i, { credits: e.target.value })}
                />
                <select aria-label={`${i + 1}번째 영역`} className={SELECT_CLASS} value={r.area} onChange={(e) => update(i, { area: e.target.value as Area | "" })}>
                  <option value="">영역 선택</option>
                  {AREAS.map((a) => (
                    <option key={a} value={a}>
                      {AREA_LABEL[a]}
                    </option>
                  ))}
                </select>
                <Button type="button" variant="ghost" size="sm" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                  삭제
                </Button>
              </div>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rows.length >= LIMITS.currentCoursesMax}
            onClick={() => onChange([...rows, { name: "", credits: "3", area: "" }])}
          >
            + 과목 추가
          </Button>
          {rows.length > 0 && <span className="text-xs text-muted-foreground">합계 {Math.round(total * 10) / 10}학점</span>}
        </div>
        {error && (
          <p id="currentCourses-error" className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
