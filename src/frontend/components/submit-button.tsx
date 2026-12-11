"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

export function SubmitButton({
  label = "Record decision",
  pendingLabel = "Recording…",
  className = "h-10 w-full",
}: {
  label?: string;
  pendingLabel?: string;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} aria-busy={pending} className={className}>
      {pending ? pendingLabel : label}
    </Button>
  );
}
