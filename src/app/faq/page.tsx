import type { Metadata } from "next";

export const metadata: Metadata = { title: "자주 묻는 질문 · AI 졸업 설계 도우미" };

const FAQ = [
  ["진단 결과를 믿고 수강 신청해도 되나요?", "참고용입니다. AI가 성적표나 안내 자료를 잘못 읽을 수 있고, 학교마다 영역 인정·이월 규정이 다릅니다. 최종 판정은 학사 시스템과 학과 사무실에서 확인하세요."],
  ["어떤 학생이 쓸 수 있나요?", "이번 버전은 부산대학교 학생 전용입니다. 단과대학과 학과(부)를 고르고, 학과 졸업요건 안내 자료를 올리면 AI가 요건 데이터로 바꾸므로 학과와 상관없이 같은 방식으로 동작합니다. 목록에 없는 학과는 '기타(직접 입력)'을 고르세요. 다른 대학은 추후 지원할 예정입니다."],
  ["재수강한 과목은 어떻게 계산하나요?", "같은 과목이 여러 번 있으면 학점은 한 번만 세고 마지막 성적을 씁니다. F·NP·U는 이수 학점에서 빠집니다. 재수강할 수 있는 성적(예: 부산대 C+ 이하), 재수강 성적 상한(예: 부산대 A0), 재수강 횟수 제한(예: 부산대 재학 중 3회, F·U 재수강은 횟수에서 제외)은 학교 학칙을 따릅니다. 평점은 이런 규정이 반영된 성적표의 인쇄 값을 그대로 쓰고, 횟수 제한은 서비스에서 검사하지 않습니다."],
  ["졸업 최저 평점도 확인하나요?", "졸업요건 확인 단계에서 '졸업 최저 평점'을 넣으면(예: 부산대 학칙 제56조 — 평점평균 2.0 이상) 진단 화면에서 성적표 평점과 비교해 보여 드립니다."],
  ["교양 영역 조건(예: 몇 개 영역 이상 이수)도 확인하나요?", "성적표에는 교양선택의 영역이 표시되지 않아 자동으로 확인하지 않습니다. 학생지원시스템의 졸업사정 화면에서 영역별 이수 현황을 확인하세요."],
  ["복수전공·부전공도 반영되나요?", "네. 성적표의 다중전공 표시나 부전공·복수전공 과목을 보고 ③단계에서 이수 방법(심화전공·복수전공·부전공·교직 등)을 미리 골라 드립니다. 부전공·복수전공·교직 과목은 일반선택이 아니라 '다중전공' 영역으로 따로 진단합니다. 영역은 전공필수·전공선택·다중전공·교양필수·교양선택·일반선택 6개입니다."],
  ["내 성적표가 저장되나요?", "원본 파일은 저장하지 않습니다. 이수 과목 목록과 진단 결과만 이름·학번 없이 저장됩니다."],
  ["통계에 내 정보가 보이나요?", "동의한 경우에만 익명으로 포함되고, 5건 미만인 단과대학·학과는 공개하지 않습니다. 개별 기록은 화면에 나타나지 않습니다."],
] as const;

export default function FaqPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold">자주 묻는 질문</h1>
      <div className="flex flex-col divide-y rounded-lg border">
        {FAQ.map(([q, a]) => (
          <details key={q} className="group px-4 py-3">
            <summary className="cursor-pointer list-none font-medium">
              <span className="mr-2 text-muted-foreground group-open:hidden">＋</span>
              <span className="mr-2 hidden text-muted-foreground group-open:inline">－</span>
              Q. {q}
            </summary>
            <p className="mt-2 pl-6 text-sm text-muted-foreground">A. {a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
