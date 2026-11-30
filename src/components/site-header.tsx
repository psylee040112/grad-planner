import Link from "next/link";
import { SERVICE_NAME } from "@/lib/constants";

const NAV = [
  { href: "/analyze", label: "분석하기" },
  { href: "/stats", label: "학점 통계" },
  { href: "/faq", label: "자주 묻는 질문" },
];

export function SiteHeader() {
  return (
    <header className="border-b bg-background">
      <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="font-semibold">
          🎓 {SERVICE_NAME}
        </Link>
        <nav className="flex gap-4 text-sm text-muted-foreground">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-foreground">
              {n.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
