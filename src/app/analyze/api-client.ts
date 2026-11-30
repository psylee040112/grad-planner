// 화면 → 서버 API 호출. 실패해도 자동 재시도하지 않는다(사용자가 버튼으로 다시 시도).
import type { ApiError } from "@/lib/types";

export class ApiCallError extends Error {
  constructor(public body: ApiError) {
    super(body.message);
  }
}

export async function postApi<T>(url: string, body: FormData | object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body),
      headers: body instanceof FormData ? undefined : { "Content-Type": "application/json" },
    });
  } catch {
    throw new ApiCallError({ error: "server", message: "처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요." });
  }
  if (res.status === 413) throw new ApiCallError({ error: "invalid_input", message: "4MB 이하 파일만 올릴 수 있습니다." });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiCallError(
      json?.error ? (json as ApiError) : { error: "server", message: "처리 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요." },
    );
  }
  return json as T;
}
