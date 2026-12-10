import { Ref, Refs } from "@/components/evidence";
import { evidenceLabel, evidenceValue, findingGuide, findingTitle } from "@/lib/describe";
import type { Evidence, Finding } from "@/lib/types";

// A contradiction shows the two records that disagree, side by side.
export function FindingRow({ finding, evidences, repeated }: { finding: Finding; evidences: Evidence[]; repeated: boolean }) {
  const guide = findingGuide(finding.code);
  const records = finding.evidence_ids.flatMap((id) => evidences.find((e) => e.evidence_id === id) ?? []);
  const compare = finding.kind === "contradiction" && records.length === 2;

  return (
    <li className="p-4">
      <h3 className="font-semibold">{findingTitle(finding.code)}</h3>
      {finding.kind === "contradiction" && (
        <p className={`text-sm ${finding.affects_payment ? "text-flag" : "text-soft"}`}>
          {finding.affects_payment ? "Affects payment" : "Does not affect payment"}
        </p>
      )}
      {/* The system explanation above may already say this sentence. */}
      {!repeated && <p className="mt-1">{finding.message}</p>}
      {guide && <p className="mt-1 text-soft">{guide.means}</p>}
      {compare ? (
        <dl className="mt-3 grid grid-cols-2 divide-x divide-line border-y border-line">
          {records.map((record) => (
            <div key={record.evidence_id} className="py-2 first:pr-3 last:pl-3">
              <dt className="text-sm text-soft">{evidenceLabel(record.evidence_id)}</dt>
              <dd>
                <span className="block text-xl font-semibold tabular-nums">{evidenceValue(record)}</span>
                <Ref id={record.evidence_id} text="Show source" />
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <div className="mt-2"><Refs ids={finding.evidence_ids} /></div>
      )}
      {guide && (
        <p className="mt-3 rounded-md bg-desk px-3 py-2">
          <strong>What to do:</strong> {guide.todo}
        </p>
      )}
    </li>
  );
}
