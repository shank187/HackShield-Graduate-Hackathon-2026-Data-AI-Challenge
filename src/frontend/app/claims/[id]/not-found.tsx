import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-paper p-5 sm:mt-8 sm:p-8">
      <h1 className="page-title">We couldn’t open this claim</h1>
      <p className="mt-2 leading-relaxed text-soft">
        Open it using its claim reference and access code.
      </p>
      <Link href="/claims/track" className={buttonVariants({ className: "mt-6 h-11 gap-2 px-5 hover:no-underline" })}>
        Follow a claim <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  );
}
