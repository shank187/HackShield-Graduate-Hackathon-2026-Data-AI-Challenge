"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { Input } from "@/components/ui/input";

export function PasswordField({ invalid }: { invalid: boolean }) {
  const [visible, setVisible] = useState(false);
  const VisibilityIcon = visible ? EyeOff : Eye;

  return (
    <div>
      <label htmlFor="password" className="mb-1.5 block text-sm font-semibold">
        Password
      </label>
      <div className="flex">
        <Input
          id="password"
          name="password"
          type={visible ? "text" : "password"}
          required
          maxLength={200}
          autoComplete="current-password"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? "sign-in-message" : undefined}
          className="relative h-11 rounded-r-none bg-paper focus-visible:z-10"
        />
        <button
          type="button"
          aria-controls="password"
          aria-label={visible ? "Hide password" : "Show password"}
          onClick={() => setVisible(!visible)}
          className="-ml-px flex min-w-20 cursor-pointer items-center justify-center gap-1.5 rounded-r-lg border border-input bg-paper px-2.5 text-sm font-medium text-link hover:bg-selected"
        >
          <VisibilityIcon aria-hidden="true" className="size-4" />
          {visible ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}
