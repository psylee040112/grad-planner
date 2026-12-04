import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const STEPS = [
  { title: "정보 입력", body: "단과대학·학과·입학년도·남은 학기(이번 학기 포함)·학기당 최대 학점을 고르고 성적표와 졸업요건 자료, 이번 학기 수강 중인 과목(선택)을 넣습니다." },
  { title: "이수 내역 확인", body: "AI가 성적표에서 과목명·학점·이수 구분·성적을 정리합니다." },
  { title: "졸업요건 확인·수정", body: "AI가 안내 자료를 영역별 요건으로 바꿉니다. 근거 문장을 보고 틀린 곳을 직접 고치세요." },
  { title: "진단과 수강 계획", body: "영역별로 몇 학점이 부족한지 계산하고, 남은 학기별 수강 계획 초안을 보여 드립니다." },
];

export default function Home() {
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4 py-6">
        <h1 className="text-3xl font-bold leading-tight sm:text-4xl">남은 졸업요건, 성적표 한 장으로 확인하세요</h1>
        <p className="text-sm font-medium text-sky-700 dark:text-sky-300">부산대학교 학생 전용</p>
        <p className="max-w-2xl text-muted-foreground">
          성적표와 학과 졸업요건 안내 자료를 올리면 AI가 이수 내역을 정리하고, 남은 요건과 학기별 수강 계획 초안을
          만들어 드립니다.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/analyze" className={buttonVariants({ size: "lg" })}>
            분석 시작하기
          </Link>
          <Link href="/stats" className={buttonVariants({ size: "lg", variant: "outline" })}>
            학점 통계 보기
          </Link>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">이용 순서</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {STEPS.map((s, i) => (
            <Card key={s.title}>
              <CardHeader>
                <CardTitle>
                  {i + 1}. {s.title}
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{s.body}</CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="grid gap-6 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">준비물</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              <b className="text-foreground">성적표</b> — PDF 또는 이미지(PNG·JPG), 4MB 이하. 학교 포털에서 내려받은
              성적증명서나 성적 조회 화면 캡처.
            </li>
            <li>
              <b className="text-foreground">학과 졸업요건 안내 자료</b> — 학과 홈페이지의 교육과정·졸업요건 안내
              파일(PDF·이미지, 4MB 이하) 또는 그 내용을 복사한 텍스트.
            </li>
          </ul>
        </div>
        <div className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">개인정보 처리 요약</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>이름·학번·연락처를 묻지 않습니다. 성적표에 적혀 있더라도 AI가 추출하지 않고 저장하지 않습니다.</li>
            <li>성적표 원본과 졸업요건 원문은 분석이 끝나면 바로 폐기하며 어디에도 저장하지 않습니다.</li>
            <li>저장하는 것: 단과대학·학과·입학년도, 이수 과목 목록(과목명·학점·이수 구분·성적), 요건, 진단 결과, 수강 계획.</li>
            <li>학점 통계에는 동의한 경우에만 익명으로 포함되며, 5건 미만인 단과대학·학과는 공개하지 않습니다.</li>
            <li>분석은 Google Gemini API로 처리됩니다.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}
