import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { signIn } from "./actions";

export const metadata: Metadata = { title: "Reviewer sign in" };

const PROBLEMS: Record<string, string> = {
  "401": "That password is not right.",
  "401-session": "Your session ended. Sign in again.",
  "422": "That password is not right.",
  "429": "Too many attempts. Wait five minutes, then try again.",
  "503": "Reviewer access is not set up: set REVIEWER_PASSWORD (12 characters or more) in .env.",
  "502": "The claim service cannot be reached.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = await searchParams;
  const message = problem && Object.hasOwn(PROBLEMS, problem) ? PROBLEMS[problem] : null;
  return (
    <div className="max-w-sm">
      <h1 className="text-2xl font-semibold">Reviewer sign in</h1>
      <p className="mt-1 text-soft">For claim handlers.</p>
      {message && (
        <p role="alert" className="mt-4 bg-flag-bg p-3 text-flag">
          {message}
        </p>
      )}
      <form action={signIn} className="mt-4 space-y-4">
        <div>
          <label htmlFor="password" className="mb-1 block text-sm font-medium">
            Password
          </label>
          <Input id="password" name="password" type="password" required maxLength={200} autoComplete="current-password" className="h-10 bg-paper" />
        </div>
        <Button type="submit" size="lg" className="h-11 px-5 text-base">
          Sign in
        </Button>
      </form>
    </div>
  );
}
