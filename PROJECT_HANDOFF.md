# PROJECT_HANDOFF — AI 졸업 설계 도우미

> 마지막 갱신: 2026-12-04 · 버전 v2.1 · 자세한 설계와 진행 기록은 [`작업기획서.md`](작업기획서.md) (§15 진행 기록, §13-1 최종 점검표)

## 1. 현재 상태

| 항목 | 내용 |
|---|---|
| 배포 주소 | https://grad-planner-omega.vercel.app/ (main에 push하면 Vercel이 자동 배포) |
| 저장소 | https://github.com/psylee040112/grad-planner (main 브랜치) |
| 버전 | v2.1 — 대학교(부산대학교만) → 단과대학 → 학과 3단계 선택, 영역 6개(다중전공 포함), 택일 요건(심화/복수/부전공/교직), 졸업 최저 평점, 통계는 대학교 → 단과대학 → 학과 |
| Airtable | 베이스 `AI-graduation-planner`, 표 `Analyses`(31필드). 2026-12-04 확인 결과 **0행** (실제 성적 기록 없음) |
| AI 모델 | `gemini-3.5-flash-lite` (Gemini 3.8 Flash 무료 등급은 503 과부하로 사용 불가) |
| README | 교수님 소개 사례 구성으로 재정리(2026-12-04). '실행 방법' 위까지가 PMS 소개 페이지. 대표 화면 `images/screenshot.png`, 단계별 캡처 `images/step2-courses.png`·`step3-requirements.png`·`step4-diagnosis-plan.png`·`stats.png`(모두 가상 데이터) |

## 2. 구조 요약

| 경로 | 역할 |
|---|---|
| `src/app/page.tsx`, `faq/` | 서비스 안내, 자주 묻는 질문 |
| `src/app/analyze/` | ① 입력 → ② 이수 내역(영역 수정) → ③ 졸업요건 확인·수정 → ④ 진단·수강 계획 |
| `src/app/stats/` | 학점 통계 (새로고침 버튼으로만 조회) |
| `src/app/api/*` | 서버 API (`transcript`, `requirements`, `requirements/confirm`, `plan`, `stats`, `health`) — Airtable·Gemini 호출은 여기서만 |
| `src/lib/courses.ts` · `diagnosis.ts` · `plan.ts` · `stats.ts` | 학점 계산·진단·계획 검증·통계 집계 (AI 관여 없음) |
| `src/lib/constants.ts` | 사이트 하단 작성자 문구(`AUTHOR_LINE`), 한도 값(`LIMITS`) |
| `prompts/` | AI 지시문 3종 + 응답 JSON 스키마 |
| `data/` | `universities.json`, `pnu-departments.json`(pusan.ac.kr 기준 단과대학 16 · 학과(부) 110) |
| `test-data/` | 가상 성적표·가상 졸업요건·정답지 (`python3 scripts/make-test-data.py`로 재생성) |
| `images/screenshot.png` | README 대표 화면 |

## 3. 환경변수

`.env.example` 참고. 같은 5개(`AIRTABLE_TOKEN`, `AIRTABLE_BASE_ID`, `AIRTABLE_TABLE_NAME`, `GEMINI_API_KEY`, `GEMINI_MODEL`)를 `.env.local`과 Vercel → Settings → Environment Variables 두 곳에 넣는다. Vercel 값을 바꾼 뒤에는 재배포해야 반영된다.

## 4. 보안·개인정보 점검 (2026-12-04)

- `.env.local`은 `.gitignore`의 `.env*` 규칙으로 제외됨 (`!.env.example`만 예외). 전체 커밋 기록에 올라간 env 파일은 `.env.example`뿐.
- 전체 커밋 기록에서 현재 `AIRTABLE_TOKEN`·`GEMINI_API_KEY`·`VERCEL_OIDC_TOKEN` 값 0건, Gemini 키(`AIza…`)·Airtable 토큰(`pat…`) 형태 0건. 예전 키는 2026-12-01 재발급·폐기 완료.
- Airtable 베이스 ID는 `작업기획서.md`(Airtable 주소)에 있음 — 토큰 없이는 접근할 수 없는 식별자라 비밀키는 아님.
- 학번: 2026-12-04 README·`src/lib/constants.ts`(사이트 하단)·`docs/안내문구.md`·`작업기획서.md`에서 삭제 후 재배포. 2026-12-04 커밋 기록도 다시 써서(학번 줄만 변경) main에 강제 push → 전체 39개 커밋에서 학번 0건. 재작성 전 백업: `~/Claude/Contest-backup-20261204/`, `~/Claude/grad-planner-before-rewrite-20261204.bundle`. 단, GitHub는 예전 커밋을 해시로 직접 열면 아직 보여 줌 → 완전 삭제는 GitHub 지원팀 요청 필요.

## 5. 남은 일

- [x] 저장소 Public 전환 (2026-12-04)
- [x] 현재 파일·사이트·커밋 기록에서 학번 삭제 (위 4절)
- [ ] (선택) GitHub 지원팀에 예전 커밋 캐시 삭제 요청 — Public 전환 전에
- [ ] 다른 기기(휴대폰 등)에서 직접 사용해 보기
- [x] 학기당 최대 학점의 부산대 근거 확인 — 운영규정 제26조, 기본값 19·도움말 반영 (2026-12-04)
- [ ] 향후: 다른 대학 확장, 교양선택 영역 분포 자동 판정, 공개 운영 시 Gemini 유료 등급 검토 (기획서 §16)

## 6. 운영 규칙

- 실제 성적표로 테스트할 때는 이름·학번을 가리고 **통계 동의를 끈다**. 끝나면 Airtable에서 그 행을 지운다.
- 공개물(README·캡처·저장소·커밋 메시지)에는 `test-data/`의 가상 데이터만 쓴다.
- 내 기록 지우기: Airtable → `Analyses` 표 → 분석 화면 ②의 분석 번호(`A-YYYYMMDD-XXXXXX`)로 `AnalysisId` 열에서 행을 찾음 → 행 번호에서 오른쪽 클릭 → **Delete record**.
- 호출이 실패해도 자동 재시도하지 않는다(예외: Gemini 과부하 429·503일 때만 대안 모델 `gemini-3.1-flash-lite`로 한 번 더 요청 — 2026-12-05 사용자 결정). 키는 서버 환경변수에만 두고 `NEXT_PUBLIC_`를 붙이지 않는다.
