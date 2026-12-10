import type { ReactNode } from "react";
import { signOut } from "@/app/login/actions";

// The pages check the session themselves: a layout is not re-run on every navigation.
export default function ReviewsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-sm text-soft">
        <p>Claims marked Sample use hand-written evidence. Not an insurance decision.</p>
        <form action={signOut}>
          <button type="submit" className="cursor-pointer py-1 text-link hover:underline">
            Sign out
          </button>
        </form>
      </div>
      {children}
    </>
  );
}
