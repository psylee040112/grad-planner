import { Alert, AlertDescription } from "@/components/ui/alert";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-bold">AI 졸업 설계 도우미</h1>
      <p className="text-muted-foreground">준비 중입니다.</p>
      <Alert>
        <AlertDescription>
          ⚠️ 이 진단과 수강 계획은 AI가 만든 참고용 초안입니다. 최종 졸업 판정은 반드시 소속 대학 학사
          시스템에서 확인하세요.
        </AlertDescription>
      </Alert>
    </main>
  );
}
