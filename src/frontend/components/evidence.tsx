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

export function EvidenceList({ evidences }: { evidences: Evidence[] }) {
  return (
    <ul className="divide-y divide-line bg-paper">
      {evidences.map((evidence) => {
        const unusable = evidence.evidence_id.startsWith("ev-error-");
        return (
          <li key={evidence.evidence_id} id={evidence.evidence_id} className="exhibit px-4 py-3">
            <p className="flex flex-wrap justify-between gap-x-3 text-sm text-soft">
              <span>{evidenceLabel(evidence.evidence_id)}</span>
              {unusable ? (
                <strong className="text-flag">Could not be used, never cited</strong>
              ) : (
                evidence.confidence < 1 && <span>Confidence {formatPercent(evidence.confidence)}</span>
              )}
            </p>
            <p className="break-words">{evidence.claim}</p>
            <p className="text-xs break-all text-soft" translate="no">
              {evidence.evidence_id}
              {evidence.source_ref && <span className="block">{evidence.source_ref}</span>}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
