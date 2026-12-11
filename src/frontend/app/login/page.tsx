import type { Metadata } from "next";
import { ArrowRight, CircleAlert } from "lucide-react";
import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";
import { signIn } from "./actions";
import { PasswordField } from "./password-field";

export const metadata: Metadata = { title: "Reviewer sign in" };

const PROBLEMS: Record<string, string> = {
  "401": "Check your password and try again.",
  "401-session": "Your session ended. Sign in again.",
  "422": "Check your password and try again.",
  "429": "Too many attempts. Wait five minutes, then try again.",
  "503": "Reviewer access needs to be set up. Contact your VeriClaim administrator.",
  "502": "We couldn’t reach the claim service. Try again in a moment.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = await searchParams;
  const message = problem ? (Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : PROBLEMS["502"]) : null;
  const invalidPassword = problem === "401" || problem === "422";
  return (
    <div className="mx-auto max-w-lg sm:mt-8">
      <div className="rounded-xl border border-line bg-paper p-5 sm:p-8">
        <h1 id="sign-in-title" className="page-title">Reviewer sign in</h1>
        <p className="page-intro">Sign in to review claims and record decisions.</p>
        <form action={signIn} aria-labelledby="sign-in-title" className="mt-6 space-y-5">
          {message && (
            <p
              id="sign-in-message"
              role="alert"
              className="flex items-start gap-2 rounded-md bg-flag-bg px-3 py-2.5 text-sm text-flag"
            >
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {message}
            </p>
          )}
          <PasswordField invalid={invalidPassword} />
          <SubmitButton label="Sign in" pendingLabel="Signing in…" className="h-11 w-full px-5" />
        </form>
      </div>
      <p className="mt-4 flex flex-wrap items-center justify-center gap-x-2 text-sm text-soft">
        Looking for your own claim?
        <Link href="/claims/track" className="inline-flex min-h-11 items-center gap-1.5 font-semibold underline decoration-link/40">
          Follow a claim <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </p>
    </div>
  );
}
