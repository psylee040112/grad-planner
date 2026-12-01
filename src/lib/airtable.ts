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

export type AirtableFields = Record<string, string | number | boolean | null>;

/** 새 행 생성 → Airtable 레코드 ID 반환. typecast 끔: 선택지에 없는 값이면 저장 실패(오타 조기 발견) */
export async function createRecord(fields: AirtableFields): Promise<string> {
  const res = await airtableFetch("", { method: "POST", body: JSON.stringify({ fields, typecast: false }) });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Airtable 저장 실패 HTTP ${res.status}: ${JSON.stringify(body?.error ?? "").slice(0, 200)}`);
  return body.id as string;
}

export async function updateRecord(id: string, fields: AirtableFields): Promise<void> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) throw new Error("잘못된 레코드 ID");
  const res = await airtableFetch(`/${id}`, { method: "PATCH", body: JSON.stringify({ fields, typecast: false }) });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(`Airtable 수정 실패 HTTP ${res.status}: ${JSON.stringify(body?.error ?? "").slice(0, 200)}`);
  }
}

export async function getRecord(id: string): Promise<AirtableFields> {
  if (!/^rec[A-Za-z0-9]{14}$/.test(id)) throw new Error("잘못된 레코드 ID");
  const res = await airtableFetch(`/${id}`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`Airtable 조회 실패 HTTP ${res.status}`);
  return body.fields as AirtableFields;
}

/** 조건에 맞는 모든 행 (100건씩 페이지). 필요한 필드만 읽는다 */
export async function listRecords(opts: { filterByFormula: string; fields: string[] }): Promise<AirtableFields[]> {
  const out: AirtableFields[] = [];
  let offset: string | undefined;
  for (let page = 0; page < 50; page++) {
    const q = new URLSearchParams({ filterByFormula: opts.filterByFormula, pageSize: "100" });
    for (const f of opts.fields) q.append("fields[]", f);
    if (offset) q.set("offset", offset);
    const res = await airtableFetch(`?${q}`);
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error(`Airtable 목록 실패 HTTP ${res.status}`);
    out.push(...body.records.map((r: { fields: AirtableFields }) => r.fields));
    offset = body.offset;
    if (!offset) break;
  }
  return out;
}
