import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function MissingReview() {
  return (
    <section className="mx-auto max-w-xl py-12 sm:py-20">
      <h1 className="page-title">Claim not found</h1>
      <p className="mt-3 text-soft">Check the claim reference or look for it in the queue.</p>
      <Link href="/reviews" className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium underline">
        <ArrowLeft aria-hidden="true" className="size-4" /> Return to the claim queue
      </Link>
    </section>
  );
}
