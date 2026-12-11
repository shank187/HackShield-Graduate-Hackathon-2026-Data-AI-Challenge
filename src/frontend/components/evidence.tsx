import { ArrowUpRight, ChevronRight } from "lucide-react";
import { evidenceLabel } from "@/lib/describe";
import { formatPercent } from "@/lib/format";
import type { Evidence } from "@/lib/types";

// A reference is always a real anchor on this page: evidence ids and clause ids are element ids.
export function Ref({ id, text }: { id: string; text?: string }) {
  const name = id.startsWith("ev-") ? evidenceLabel(id) : `Clause ${id}`;
  return (
    <a href={`#${id}`} title={id} aria-label={text && `${text}: ${name}`} className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-md border border-line bg-paper px-2 text-sm font-medium break-words hover:border-link hover:bg-ice-50">
      {text ?? name}
      <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
    </a>
  );
}

export function Refs({ ids }: { ids: string[] }) {
  if (ids.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <li key={id}><Ref id={id} /></li>
      ))}
    </ul>
  );
}

// Records grouped by the file they were read from, so a reviewer scans one source at a time.
const SOURCES: [string, string][] = [
  ["ev-error-", "Could not be read"],
  ["ev-form-", "Claim form"],
  ["ev-image-", "Photos"],
  ["ev-pdf-", "Repair estimate"],
  ["ev-policy-", "Policy"],
];

export function SourceDetails({ label, recordId, reference }: { label: string; recordId?: string; reference?: string | null }) {
  return (
    <details className="group mt-1.5">
      <summary
        aria-label={`Source details for ${label}`}
        className="inline-flex min-h-8 w-fit cursor-pointer list-none items-center gap-1.5 rounded-sm text-sm font-medium text-link hover:underline [&::-webkit-details-marker]:hidden"
      >
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 group-open:rotate-90" />
        Source details
      </summary>
      <dl className="mt-1 mb-1.5 max-w-[72ch] space-y-2 rounded-md bg-band px-3.5 py-3 text-sm">
        {recordId && (
          <div>
            <dt className="font-semibold">Record ID</dt>
            <dd className="mt-0.5 font-mono wrap-anywhere text-soft" translate="no">{recordId}</dd>
          </div>
        )}
        {reference && (
          <div>
            <dt className="font-semibold">Source reference</dt>
            <dd className="mt-0.5 font-mono wrap-anywhere text-soft" translate="no">{reference}</dd>
          </div>
        )}
      </dl>
    </details>
  );
}

export function EvidenceList({ evidences }: { evidences: Evidence[] }) {
  if (evidences.length === 0) return <p className="text-sm text-soft">No evidence records are available for this claim.</p>;
  const sourceOf = (id: string) => SOURCES.find(([prefix]) => id.startsWith(prefix))?.[1] ?? "Other";
  const groups = [...SOURCES.map(([, name]) => name), "Other"]
    .map((name) => ({ name, records: evidences.filter((e) => sourceOf(e.evidence_id) === name) }))
    .filter((group) => group.records.length > 0);
  return (
    <div>
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name} className="border-t border-line first:border-t-0">
          <h3 className="flex items-baseline gap-2 border-b border-line bg-band px-4 py-2.5 text-sm font-semibold sm:px-5">
            {group.name} <span className="font-normal text-soft tabular-nums">({group.records.length})</span>
          </h3>
          <ul className="divide-y divide-line">
            {group.records.map((evidence) => {
              const unusable = evidence.evidence_id.startsWith("ev-error-");
              const label = evidenceLabel(evidence.evidence_id);
              return (
                <li
                  key={evidence.evidence_id}
                  id={evidence.evidence_id}
                  className="exhibit grid gap-x-5 gap-y-1 px-4 pt-3.5 pb-2.5 focus-visible:outline-offset-[-2px] sm:grid-cols-[9rem_minmax(0,1fr)] sm:px-5 lg:grid-cols-[11rem_minmax(0,1fr)]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-6 wrap-anywhere">{label}</p>
                    {unusable || evidence.confidence < 1 ? (
                      <p className="text-sm">
                        {unusable ? <strong className="text-flag">Never cited</strong> : <span className="text-soft tabular-nums">{formatPercent(evidence.confidence)} confidence</span>}
                      </p>
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <p className="max-w-[72ch] leading-6 text-pretty wrap-anywhere">{evidence.claim}</p>
                    <SourceDetails label={label} recordId={evidence.evidence_id} reference={evidence.source_ref} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
