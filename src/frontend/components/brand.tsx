import Link from "next/link";

// The mark: a citation around a check, because every decision here points to its evidence.
// app/icon.svg draws the same paths.
function Mark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-6">
      <path d="M8 4H4.5v16H8M16 4h3.5v16H16" stroke="currentColor" />
      <path d="m8.5 12.25 2.5 2.5 4.75-5.5" className="stroke-shell-accent" />
    </svg>
  );
}

export function Brand({ href, caption, label }: { href: string; caption: string; label?: string }) {
  return (
    <Link href={href} aria-label={label} className="inline-flex min-h-control w-fit items-center gap-2.5 text-white hover:no-underline">
      <span className="brand-symbol" aria-hidden="true"><Mark /></span>
      <span className="min-w-0">
        <span className="block text-[1.625rem] leading-none font-bold tracking-[-0.035em]">Veri<span className="text-shell-soft">Claim</span></span>
        <span className="mt-0.5 block text-[0.8125rem] leading-tight font-medium text-shell-text">{caption}</span>
      </span>
    </Link>
  );
}
