# AI 졸업 설계 도우미

성적표와 학과 졸업요건 안내 자료를 올리면 AI가 이수 내역을 정리하고, 남은 졸업요건과 학기별 수강 계획 초안을 알려 주는 웹사이트입니다. 부산대학교 학생 전용이며, 단과대학별·학과별 익명 학점 통계도 보여 줍니다.

- 배포 주소: https://grad-planner-omega.vercel.app
- 만든 사람: 심리학과 이범희
- 기획서: [`작업기획서.md`](작업기획서.md) (진행 기록 §15)

> ⚠️ 진단과 수강 계획은 AI가 만든 참고용 초안입니다. 최종 졸업 판정은 소속 대학 학사 시스템에서 확인하세요.

## 구조

| 경로 | 역할 |
|---|---|
| `src/app/page.tsx`, `faq/` | 서비스 안내, 자주 묻는 질문 |
| `src/app/analyze/` | ① 입력 → ② 이수 내역(영역 수정 가능) → ③ 졸업요건 확인·수정 → ④ 진단·수강 계획 |
| `src/app/stats/` | 학점 통계 (새로고침 버튼으로만 조회) |
| `src/app/api/*` | 서버 API — Airtable·Gemini 호출은 여기서만 |
| `src/lib/courses.ts` · `diagnosis.ts` · `plan.ts` · `stats.ts` | 학점 계산·진단·계획 검증·통계 집계 (AI 관여 없음) |
| `prompts/` | AI 지시문 3종 + 응답 JSON 스키마 |
| `docs/` | 안내 문구, 데이터 형식, 환경 세팅 가이드 |
| `test-data/` | 가상 성적표·가상 졸업요건·정답지 (`python3 scripts/make-test-data.py`로 재생성) |

## 로컬 실행

```bash
npm install
cp .env.example .env.local   # 값 채우기 (아래)
npm run dev                  # http://localhost:3000 (사용 중이면 3001)
```

| 환경변수 | 내용 |
|---|---|
| `AIRTABLE_TOKEN` | Airtable 개인 토큰 (data.records:read/write, schema.bases:read/write) |
| `AIRTABLE_BASE_ID` | `app…` |
| `AIRTABLE_TABLE_NAME` | `Analyses` |
| `GEMINI_API_KEY` | Google AI Studio 키 |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` |

같은 5개를 Vercel → Settings → Environment Variables에도 넣고 재배포해야 합니다. `NEXT_PUBLIC_` 접두사는 붙이지 않습니다.

## 원칙

- 키는 서버 환경변수에만 둡니다(`server-only`). 화면 코드에 넣지 않습니다.
- 성적표 원본과 졸업요건 원문은 저장하지 않습니다. 이름·학번을 받지 않습니다.
- AI가 만든 값과 사용자가 확인·수정한 값은 Airtable의 다른 칸에 저장합니다.
- 호출이 실패해도 자동으로 재시도하지 않습니다.
- 테스트는 가상 성적표로만 합니다.
