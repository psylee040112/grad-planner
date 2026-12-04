// Analyses 표와 필드를 기획서 §5대로 만든다. 이미 있는 필드는 건너뛴다(여러 번 실행해도 안전).
// 실행: node --env-file=.env.local scripts/create-airtable-schema.mjs
// 토큰 값은 출력하지 않는다. 실패해도 자동 재시도하지 않는다.

const { AIRTABLE_TOKEN, AIRTABLE_BASE_ID } = process.env;
const TABLE = process.env.AIRTABLE_TABLE_NAME || "Analyses";
if (!AIRTABLE_TOKEN || !AIRTABLE_BASE_ID) {
  console.error("❌ .env.local에 AIRTABLE_TOKEN, AIRTABLE_BASE_ID가 필요합니다.");
  process.exit(1);
}

const AREA_NOTE = "전공필수·전공선택·교양필수·교양선택·일반선택";
const text = (name, description) => ({ name, type: "singleLineText", description });
const long = (name, description) => ({ name, type: "multilineText", description });
const num = (name, precision, description) => ({ name, type: "number", options: { precision }, description });
const check = (name, description) => ({ name, type: "checkbox", options: { icon: "check", color: "greenBright" }, description });
const select = (name, choices, description) => ({ name, type: "singleSelect", options: { choices: choices.map((c) => ({ name: c })) }, description });

// 순서 = 표의 열 순서. 첫 필드가 기본(primary) 필드.
const FIELDS = [
  text("AnalysisId", "분석 번호 (서버: A-YYYYMMDD-랜덤6자)"),
  text("School", "학교 (v2: 항상 부산대학교)"),
  text("College", "단과대학 (v2: 드롭다운)"),
  text("Major", "학과(부) (드롭다운 값 또는 기타 직접 입력)"),
  check("MajorCustom", "학과를 '기타(직접 입력)'으로 넣었는지 (v2)"),
  num("AdmissionYear", 0, "입학년도 (사용자)"),
  num("RemainingSemesters", 0, "남은 학기 수 1~12, 이번 학기 포함 (사용자, 2026-12-04부터)"),
  num("MaxCreditsPerSemester", 0, "학기당 최대 수강 학점 9~24 (사용자)"),
  check("StatsConsent", "학점 통계 제공 동의 (사용자)"),
  select("RequirementsSource", ["file", "text"], "졸업요건 자료 형태 (서버)"),
  long("CoursesJson", "이수 내역 — Gemini 추출"),
  long("ConfirmedCoursesJson", "이수 내역 — 사용자가 영역을 수정한 확정본 (수정 없으면 빈칸)"),
  check("CoursesEdited", "사용자가 과목 영역을 수정했는지"),
  num("CourseCount", 0, "과목 수 (서버)"),
  long("CurrentCoursesJson", "이번 학기 수강 중 과목 — 사용자 입력(이수 예정). 이수 학점·평점·통계에 넣지 않음 (빈칸 = 미입력)"),
  num("EarnedCredits", 1, "총 이수 학점 (서버 계산)"),
  num("Gpa", 2, "평점 (성적표 인쇄값 우선, 서버)"),
  select("GpaScale", ["4.5", "4.3", "4.0"], "평점 만점 (서버)"),
  select("GpaSource", ["printed", "computed"], "평점 출처 (서버)"),
  long("AiRequirementsJson", `졸업요건 — Gemini 변환본 (영역: ${AREA_NOTE})`),
  long("ConfirmedRequirementsJson", "졸업요건 — 사용자 확인·수정본"),
  check("RequirementsEdited", "사용자가 AI 변환본을 수정했는지 (서버 비교)"),
  { name: "ConfirmedAt", type: "dateTime", options: { dateFormat: { name: "iso" }, timeFormat: { name: "24hour" }, timeZone: "Asia/Seoul" }, description: "요건 확정 일시 (서버)" },
  long("DiagnosisJson", "진단 — 서버 계산 (AI 관여 없음)"),
  check("AllMet", "전체 요건 충족 (서버)"),
  num("TotalShortfall", 1, "총 부족 학점 (서버)"),
  long("AiPlanJson", "학기별 수강 계획 — Gemini 초안"),
  check("PlanValid", "수강 계획 서버 검증 통과"),
  select("Status", ["extracted", "converted", "confirmed", "planned", "error"], "진행 상태 (서버)"),
  long("ErrorMessage", "오류 내용 (서버)"),
  text("ModelName", "사용한 Gemini 모델 (서버)"),
];
const CREATED_AT = { name: "CreatedAt", type: "createdTime", description: "분석 일시 (자동)" };

const api = async (method, path, body) => {
  const res = await fetch(`https://api.airtable.com/v0/meta/bases/${AIRTABLE_BASE_ID}${path}`, {
    method,
    headers: { Authorization: `Bearer ${AIRTABLE_TOKEN}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(json.error ?? json)}`);
  return json;
};

const listTables = async () => (await api("GET", "/tables")).tables;

let table = (await listTables()).find((t) => t.name === TABLE);
if (!table) {
  table = await api("POST", "/tables", { name: TABLE, description: "AI 졸업 설계 도우미 — 분석 1건 = 1행", fields: FIELDS });
  console.log(`✅ 표 '${TABLE}' 생성 (필드 ${FIELDS.length}개)`);
} else {
  console.log(`ℹ️  표 '${TABLE}'이 이미 있습니다. 빠진 필드만 추가합니다.`);
  const have = new Set(table.fields.map((f) => f.name));
  for (const f of FIELDS.slice(1)) {
    if (have.has(f.name)) continue;
    await api("POST", `/tables/${table.id}/fields`, f);
    console.log(`  + ${f.name}`);
  }
}

// CreatedAt(생성 시각)은 API로 만들 수 없을 수 있어 따로 시도한다.
table = (await listTables()).find((t) => t.name === TABLE);
if (!table.fields.some((f) => f.name === CREATED_AT.name)) {
  try {
    await api("POST", `/tables/${table.id}/fields`, CREATED_AT);
    console.log("  + CreatedAt");
  } catch {
    console.log("⚠️  CreatedAt은 API로 만들 수 없습니다 → Airtable 화면에서 직접 추가: 필드 이름 'CreatedAt', 형식 'Created time'");
  }
}

// 검증: 기대 필드와 실제 필드 비교
table = (await listTables()).find((t) => t.name === TABLE);
const actual = new Map(table.fields.map((f) => [f.name, f.type]));
const expected = [...FIELDS, CREATED_AT];
const missing = expected.filter((f) => !actual.has(f.name)).map((f) => f.name);
const wrongType = expected.filter((f) => actual.has(f.name) && actual.get(f.name) !== f.type).map((f) => `${f.name}(${actual.get(f.name)}≠${f.type})`);
const extra = [...actual.keys()].filter((n) => !expected.some((f) => f.name === n));
console.log(`\n검증: 기대 ${expected.length}개 / 실제 ${actual.size}개`);
console.log(missing.length ? `❌ 없음: ${missing.join(", ")}` : "✅ 빠진 필드 없음");
console.log(wrongType.length ? `❌ 형식 다름: ${wrongType.join(", ")}` : "✅ 형식 모두 일치");
if (extra.length) console.log(`ℹ️  기획서에 없는 필드: ${extra.join(", ")}`);
console.log(`기본 필드: ${table.fields[0].name}`);
