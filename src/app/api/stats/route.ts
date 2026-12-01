import { connection } from "next/server";
import { listRecords } from "@/lib/airtable";
import { fail, SERVER } from "@/lib/api-errors";
import { aggregate, type StatRow, type StatsResult } from "@/lib/stats";

// 학점 통계: 통계 동의(StatsConsent)한 행만, 개별 행은 응답에 넣지 않는다. 화면의 새로고침 버튼으로만 호출된다.
export type StatsResponse = StatsResult;

export async function GET() {
  await connection(); // 빌드 때 미리 만들지 않고 요청마다 실행
  let rows: StatRow[];
  try {
    const records = await listRecords({
      filterByFormula: "AND({StatsConsent}, {Gpa} != BLANK())",
      fields: ["School", "Major", "Gpa", "GpaScale", "EarnedCredits"],
    });
    rows = records
      .filter((f) => typeof f.Gpa === "number" && f.School && f.Major)
      .map((f) => ({
        school: String(f.School),
        major: String(f.Major),
        gpa: f.Gpa as number,
        scale: Number(f.GpaScale ?? 4.5),
        earned: typeof f.EarnedCredits === "number" ? f.EarnedCredits : null,
      }));
  } catch (e) {
    console.error("[stats]", e);
    return fail(502, SERVER);
  }
  return Response.json(aggregate(rows) satisfies StatsResponse, { headers: { "Cache-Control": "no-store" } });
}
