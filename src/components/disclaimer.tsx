import { Alert, AlertDescription } from "@/components/ui/alert";
import { DISCLAIMER } from "@/lib/constants";

export function Disclaimer({ className }: { className?: string }) {
  return (
    <Alert className={className}>
      <AlertDescription>⚠️ {DISCLAIMER}</AlertDescription>
    </Alert>
  );
}
