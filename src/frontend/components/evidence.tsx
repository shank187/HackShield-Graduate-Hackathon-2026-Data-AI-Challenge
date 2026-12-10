import { evidenceLabel } from "@/lib/describe";
import { formatPercent } from "@/lib/format";
import type { Evidence } from "@/lib/types";

// A reference is always a real anchor on this page: evidence ids and clause ids are element ids.
export function Ref({ id, text }: { id: string; text?: string }) {
  const name = id.startsWith("ev-") ? evidenceLabel(id) : `Clause ${id}`;
  return (
    <a href={`#${id}`} title={id} aria-label={text && `${text}: ${name}`} className="inline-block rounded-sm border border-l-[3px] border-line border-l-primary bg-paper px-2 py-0.5 text-sm">
      {text ?? name}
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

export function EvidenceList({ evidences }: { evidences: Evidence[] }) {
  const sourceOf = (id: string) => SOURCES.find(([prefix]) => id.startsWith(prefix))?.[1] ?? "Other";
  const groups = [...SOURCES.map(([, name]) => name), "Other"]
    .map((name) => ({ name, records: evidences.filter((e) => sourceOf(e.evidence_id) === name) }))
    .filter((group) => group.records.length > 0);
  return (
    <div className="bg-paper">
      {groups.map((group) => (
        <section key={group.name} aria-label={group.name}>
          <h3 className="border-y border-line bg-desk px-5 py-2 text-sm font-semibold">
            {group.name} <span className="font-normal text-soft">({group.records.length})</span>
          </h3>
          <ul className="divide-y divide-line">
            {group.records.map((evidence) => {
              const unusable = evidence.evidence_id.startsWith("ev-error-");
              return (
                <li key={evidence.evidence_id} id={evidence.evidence_id} className="exhibit grid gap-x-6 gap-y-1 px-5 py-3 sm:grid-cols-[11rem_minmax(0,1fr)_auto]">
                  <p className="text-sm font-medium text-soft">{evidenceLabel(evidence.evidence_id)}</p>
                  <div className="min-w-0">
                    <p className="break-words">{evidence.claim}</p>
                    <p className="mt-0.5 text-xs break-all text-soft/80" translate="no">
                      {evidence.evidence_id}
                      {evidence.source_ref && <>, {evidence.source_ref}</>}
                    </p>
                  </div>
                  <p className="text-sm sm:text-right">
                    {unusable ? (
                      <strong className="text-flag">Never cited</strong>
                    ) : (
                      evidence.confidence < 1 && <span className="rounded-full bg-wait-bg px-2 py-0.5 text-wait tabular-nums">{formatPercent(evidence.confidence)} sure</span>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
