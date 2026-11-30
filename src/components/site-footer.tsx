import { AUTHOR_LINE } from "@/lib/constants";
import { Disclaimer } from "./disclaimer";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t bg-muted/40">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground">
        <Disclaimer />
        <p>
          {AUTHOR_LINE} · 이 서비스는 이름·학번 등 개인을 식별할 수 있는 정보를 받지 않으며, 성적표 원본을 저장하지
          않습니다.
        </p>
      </div>
    </footer>
  );
}
