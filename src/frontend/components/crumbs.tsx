import { ChevronRight } from "lucide-react";
import Link from "next/link";

// Where you are, and a way back to every level above. The last step is the current page.
export function Crumbs({ steps }: { steps: [label: string, href?: string][] }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-sm">
        {steps.map(([label, href], index) => (
          <li key={label} className="flex items-center gap-1.5">
            {index > 0 && <ChevronRight aria-hidden="true" className="size-3.5 text-soft" />}
            {href ? <Link href={href} className="font-medium">{label}</Link> : <span aria-current="page" className="text-soft break-all">{label}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
