import "server-only";
import { env } from "./env";

// Gemini 호출은 이 모듈에서만 한다. 대기 상한 60초, 자동 재시도·자동 모델 전환 없음.
export const GEMINI_TIMEOUT_MS = 60_000;
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/** 연결 확인: 생성 호출 없이 모델 정보만 조회 (키·모델 이름 검증, 사용량 거의 없음) */
export async function pingGemini(): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await fetch(`${BASE}/${env("GEMINI_MODEL")}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      headers: { "x-goog-api-key": env("GEMINI_API_KEY") },
    });
    return { ok: res.ok, detail: res.ok ? `모델 ${env("GEMINI_MODEL")} 확인` : `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.name : "unknown" };
  }
}
