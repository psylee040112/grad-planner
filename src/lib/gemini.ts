import "server-only";
import Ajv from "ajv";
import { env } from "./env";

// Gemini 호출은 이 모듈에서만 한다. 대기 상한 60초, 자동 재시도·자동 모델 전환 없음.
export const GEMINI_TIMEOUT_MS = 60_000;
const BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const ajv = new Ajv({ allErrors: true });

export class GeminiError extends Error {
  constructor(public kind: "busy" | "format" | "server", message: string) {
    super(message);
  }
}

export interface InlineFile { mimeType: string; data: Buffer }

/** 지시문(+파일)을 보내 JSON 스키마에 맞는 결과를 받는다. 스키마 불일치면 GeminiError("format") */
export async function generateJson<T>(opts: { prompt: string; schema: object; file?: InlineFile }): Promise<T> {
  const parts: object[] = [];
  if (opts.file) parts.push({ inlineData: { mimeType: opts.file.mimeType, data: opts.file.data.toString("base64") } });
  parts.push({ text: opts.prompt });

  let res: Response;
  try {
    res = await fetch(`${BASE}/${env("GEMINI_MODEL")}:generateContent`, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      headers: { "x-goog-api-key": env("GEMINI_API_KEY"), "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: opts.schema, temperature: 0 },
      }),
    });
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "TimeoutError" || name === "AbortError") throw new GeminiError("busy", "Gemini 응답 시간 초과(60초)");
    throw new GeminiError("server", `Gemini 연결 실패: ${name}`);
  }

  if (res.status === 429 || res.status === 503) throw new GeminiError("busy", `Gemini HTTP ${res.status}`);
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new GeminiError("server", `Gemini HTTP ${res.status}: ${body?.error?.message ?? ""}`.slice(0, 300));

  const text: string | undefined = body?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
  if (!text) throw new GeminiError("format", `Gemini 응답 없음 (finishReason: ${body?.candidates?.[0]?.finishReason ?? "?"})`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new GeminiError("format", "Gemini 응답이 JSON이 아님");
  }
  const validate = ajv.compile(opts.schema);
  if (!validate(parsed)) throw new GeminiError("format", `스키마 불일치: ${ajv.errorsText(validate.errors).slice(0, 300)}`);
  return parsed as T;
}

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
