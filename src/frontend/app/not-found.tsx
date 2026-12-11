import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl rounded-xl border border-line bg-paper p-5 sm:mt-8 sm:p-8">
      <h1 className="page-title">Page not found</h1>
      <p className="mt-2 leading-relaxed text-soft">Check the address or return to the claims portal.</p>
      <Link href="/" className={buttonVariants({ className: "mt-6 h-11 px-5 hover:no-underline" })}>
        Go to claims portal
      </Link>
    </div>
  );
}
