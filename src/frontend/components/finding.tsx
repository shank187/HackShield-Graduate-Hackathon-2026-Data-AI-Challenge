import { ArrowUpRight, TriangleAlert } from "lucide-react";
import { Refs } from "@/components/evidence";
import { evidenceLabel, evidenceValue, findingGuide, findingTitle } from "@/lib/describe";
import type { Evidence, Finding } from "@/lib/types";

// A contradiction shows the two records that disagree, side by side. Each value links to its source.
export function FindingRow({ finding, evidences, repeated }: { finding: Finding; evidences: Evidence[]; repeated: boolean }) {
  const guide = findingGuide(finding.code);
  const records = finding.evidence_ids.flatMap((id) => evidences.find((e) => e.evidence_id === id) ?? []);
  const compare = finding.kind === "contradiction" && records.length === 2;
  const serious = finding.affects_payment;

  return (
    <li className="flex items-start gap-3 px-5 py-4">
      <TriangleAlert aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${serious ? "text-flag" : "text-wait"}`} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
          <h3 className="font-semibold">{findingTitle(finding.code)}</h3>
          {finding.kind === "contradiction" && (
            <span className={`text-sm font-medium ${serious ? "text-flag" : "text-soft"}`}>
              {serious ? "Affects payment" : "Does not affect payment"}
            </span>
          )}
        </div>
        {/* The system explanation above may already say this sentence. */}
        {!repeated && <p className="mt-1 break-words">{finding.message}</p>}
        {guide && <p className="mt-1 text-sm text-soft">{guide.means}</p>}
        {compare ? (
          <ul className="mt-3 grid gap-x-4 gap-y-2 border-y border-line py-2 sm:grid-cols-2">
            {records.map((record) => (
              <li key={record.evidence_id}>
                <a href={`#${record.evidence_id}`} className="group flex min-h-11 items-start justify-between gap-2 py-1 hover:no-underline">
                  <span className="min-w-0">
                    <span className="block text-sm text-soft">{evidenceLabel(record.evidence_id)}</span>
                    <span className="block font-semibold break-words tabular-nums group-hover:underline">{evidenceValue(record)}</span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="mt-1 size-4 shrink-0" />
                </a>
              </li>
            ))}
          </ul>
        ) : finding.evidence_ids.length > 0 ? (
          <div className="mt-2"><Refs ids={finding.evidence_ids} /></div>
        ) : null}
        {guide && <p className="mt-3 text-sm">{guide.todo}</p>}
      </div>
    </li>
  );
}
