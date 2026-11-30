import "server-only";

// 서버 전용 환경변수. 화면(클라이언트) 코드에서 이 파일을 불러오면 빌드가 실패한다.
const NAMES = ["AIRTABLE_TOKEN", "AIRTABLE_BASE_ID", "AIRTABLE_TABLE_NAME", "GEMINI_API_KEY", "GEMINI_MODEL"] as const;
type EnvName = (typeof NAMES)[number];

export function env(name: EnvName): string {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name}이(가) 없습니다.`);
  return v;
}

export function missingEnv(): EnvName[] {
  return NAMES.filter((n) => !process.env[n]);
}
