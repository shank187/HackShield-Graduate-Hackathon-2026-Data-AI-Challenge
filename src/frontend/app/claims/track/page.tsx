import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { myClaims } from "@/lib/claim-access";
import { openClaim } from "./actions";

export const metadata: Metadata = { title: "Follow a claim" };

export default async function Track({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = await searchParams;
  const mine = await myClaims();
  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold">Follow a claim</h1>
      {mine.length > 0 && (
        <section className="mt-4 bg-paper p-4">
          <h2 className="font-semibold">Sent from this browser</h2>
          <ul className="mt-1">
            {mine.map((id) => (
              <li key={id} className="py-1">
                <Link href={`/claims/${id}`} translate="no">
                  {id}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {problem && (
        <p role="alert" className="mt-4 bg-flag-bg p-3 text-flag">
          {problem === "1" ? "No claim matches this reference and access code." : "The claim service cannot be reached."}
        </p>
      )}
      <form action={openClaim} className="mt-4 space-y-4">
        <div>
          <label htmlFor="claim_id" className="mb-1 block text-sm font-medium">
            Reference
          </label>
          <Input id="claim_id" name="claim_id" required maxLength={64} autoComplete="off" spellCheck={false} className="h-10 bg-paper" />
        </div>
        <div>
          <label htmlFor="access_code" className="mb-1 block text-sm font-medium">
            Access code
          </label>
          <Input id="access_code" name="access_code" required maxLength={64} autoComplete="off" spellCheck={false} className="h-10 bg-paper" />
        </div>
        <Button type="submit" size="lg" className="h-11 px-5 text-base">
          Show my claim
        </Button>
      </form>
    </div>
  );
}
