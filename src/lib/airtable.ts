import "server-only";
import { env } from "./env";

// Airtable 호출은 이 모듈에서만 한다. 실패해도 자동 재시도하지 않는다.
const TIMEOUT_MS = 15_000;

export async function airtableFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = `https://api.airtable.com/v0/${env("AIRTABLE_BASE_ID")}/${encodeURIComponent(env("AIRTABLE_TABLE_NAME"))}${path}`;
  return fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { Authorization: `Bearer ${env("AIRTABLE_TOKEN")}`, "Content-Type": "application/json", ...init.headers },
  });
}

/** 연결 확인: 레코드 1건 읽기 권한이 있는지 */
export async function pingAirtable(): Promise<{ ok: boolean; detail: string }> {
  try {
    const res = await airtableFetch("?maxRecords=1&fields%5B%5D=AnalysisId");
    return { ok: res.ok, detail: res.ok ? "읽기 성공" : `HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, detail: e instanceof Error ? e.name : "unknown" };
  }
}
