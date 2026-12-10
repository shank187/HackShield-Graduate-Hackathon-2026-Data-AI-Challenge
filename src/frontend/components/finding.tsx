import { ArrowRight, TriangleAlert } from "lucide-react";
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
    <li className="p-5">
      <div className="flex items-start gap-3">
        <span className={`grid size-8 shrink-0 place-items-center rounded-full ${serious ? "bg-flag-bg text-flag" : "bg-wait-bg text-wait"}`}>
          <TriangleAlert aria-hidden="true" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{findingTitle(finding.code)}</h3>
            {finding.kind === "contradiction" && (
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${serious ? "bg-flag-bg text-flag" : "bg-desk text-soft"}`}>
                {serious ? "Affects payment" : "Does not affect payment"}
              </span>
            )}
          </div>
          {/* The system explanation above may already say this sentence. */}
          {!repeated && <p className="mt-1">{finding.message}</p>}
          {guide && <p className="mt-0.5 text-sm text-soft">{guide.means}</p>}
        </div>
      </div>
      {compare ? (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:pl-11">
          {records.map((record) => (
            <a key={record.evidence_id} href={`#${record.evidence_id}`} className="group rounded-lg border border-line px-4 py-3 text-ink hover:border-primary hover:no-underline">
              <span className="block text-sm text-soft">{evidenceLabel(record.evidence_id)}</span>
              <span className="block text-xl font-semibold tabular-nums">{evidenceValue(record)}</span>
              <span className="mt-1 block text-xs font-medium text-link group-hover:underline">Show source</span>
            </a>
          ))}
        </div>
      ) : (
        <div className="mt-2 sm:pl-11">
          <Refs ids={finding.evidence_ids} />
        </div>
      )}
      {guide && (
        <p className="mt-3 flex gap-2 rounded-lg bg-desk px-4 py-2.5 text-sm sm:ml-11">
          <ArrowRight aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
          <span>
            <strong>What to do:</strong> {guide.todo}
          </span>
        </p>
      )}
    </li>
  );
}
