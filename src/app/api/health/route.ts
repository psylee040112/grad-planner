import { missingEnv } from "@/lib/env";
import { pingAirtable } from "@/lib/airtable";
import { pingGemini } from "@/lib/gemini";

// 3단계 연결 확인용. 키 값은 절대 응답에 넣지 않는다.
export async function GET() {
  const missing = missingEnv();
  if (missing.length) {
    return Response.json({ ok: false, missing }, { status: 500 });
  }
  const [airtable, gemini] = await Promise.all([pingAirtable(), pingGemini()]);
  const ok = airtable.ok && gemini.ok;
  return Response.json({ ok, airtable, gemini, checkedAt: new Date().toISOString() }, { status: ok ? 200 : 502 });
}
