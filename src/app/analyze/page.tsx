import type { Metadata } from "next";
import { AnalyzeWizard } from "./analyze-wizard";

export const metadata: Metadata = { title: "분석하기 · AI 졸업 설계 도우미" };

export default function AnalyzePage() {
  return <AnalyzeWizard />;
}
