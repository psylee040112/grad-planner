import "server-only";
import { updateRecord } from "./airtable";
import { GeminiError } from "./gemini";
import type { ApiError } from "./types";

export const fail = (status: number, body: ApiError) => Response.json(body, { status });

export const BUSY: ApiError = { error: "busy", message: "지금 이용자가 많아 처리할 수 없습니다. 몇 분 뒤 다시 시도해 주세요." };
export const FORMAT: ApiError = { error: "format", message: "AI가 결과를 정해진 형식으로 만들지 못했습니다. 다시 시도하거나 더 선명한 파일을 올려 주세요." };
export const SERVER: ApiError = { error: "server", message: "처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요." };

/** Gemini 오류 → 응답. 이미 행이 있으면 Status=error, ErrorMessage 기록 (기록 실패는 무시, 재시도 없음) */
export async function geminiFailure(e: unknown, tag: string, recordId?: string): Promise<Response> {
  const msg = e instanceof Error ? e.message : String(e);
  console.error(`[${tag}]`, msg);
  if (recordId) await updateRecord(recordId, { Status: "error", ErrorMessage: `[${tag}] ${msg}`.slice(0, 1000) }).catch(() => {});
  if (e instanceof GeminiError && e.kind === "busy") return fail(503, BUSY);
  if (e instanceof GeminiError && e.kind === "format") return fail(502, FORMAT);
  return fail(502, SERVER);
}

export const isRecordId = (v: unknown): v is string => typeof v === "string" && /^rec[A-Za-z0-9]{14}$/.test(v);
