const STEPS = ["정보 입력", "이수 내역 확인", "졸업요건 확인", "진단·수강 계획"];

export function StepIndicator({ current }: { current: 1 | 2 | 3 | 4 }) {
  return (
    <ol className="flex flex-wrap gap-x-2 gap-y-1 text-sm">
      {STEPS.map((label, i) => {
        const n = i + 1;
        const state = n < current ? "done" : n === current ? "now" : "todo";
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={
                state === "now"
                  ? "font-semibold text-foreground"
                  : state === "done"
                    ? "text-foreground/70"
                    : "text-muted-foreground"
              }
              aria-current={state === "now" ? "step" : undefined}
            >
              {"①②③④"[i]} {label}
            </span>
            {n < STEPS.length && <span className="text-muted-foreground">→</span>}
          </li>
        );
      })}
    </ol>
  );
}
