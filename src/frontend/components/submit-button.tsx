"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";

// A decision is final: the button locks while it is being saved, so it cannot be sent twice.
export function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} className="h-10 w-full">
      {pending ? "Recording…" : "Record decision"}
    </Button>
  );
}
