import { formatDay, formatEuros, formatScore } from "@/lib/format";
import type { Evidence, Review } from "@/lib/types";
import { Panel } from "./panel";

const find = (evidences: Evidence[], id: string) => evidences.find((e) => e.evidence_id === id)?.attributes ?? {};
const text = (value: unknown) => (typeof value === "string" ? value : undefined);
const number = (value: unknown) => (typeof value === "number" ? value : undefined);

export function Timeline({ review: { evidences, findings } }: { review: Review }) {
  const policy = find(evidences, "ev-policy-dates");
  const events = [
    { label: "Policy starts", date: text(policy.effective_from), id: "ev-policy-dates" },
    { label: "Incident", date: text(find(evidences, "ev-form-incident-date").value), id: "ev-form-incident-date" },
    { label: "Repair estimate", date: text(find(evidences, "ev-pdf-estimate-date").date), id: "ev-pdf-estimate-date" },
    { label: "Policy ends", date: text(policy.effective_to), id: "ev-policy-dates" },
  ]
    .filter((e): e is { label: string; date: string; id: string } => Boolean(e.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (events.length === 0) return null;
  const flagged = new Set(
    findings.filter((f) => f.code === "DATE_ORDER" || f.code === "OUT_OF_POLICY_DATES").flatMap((f) => f.evidence_ids),
  );
  return (
    <Panel title="Dates in order">
      <ol>
        {events.map((event) => {
          const bad = flagged.has(event.id) && !event.label.startsWith("Policy");
          return (
            <li key={event.label} className="relative border-l-2 border-line pb-4 pl-5 last:border-transparent last:pb-0">
              <span aria-hidden="true" className={`absolute top-1.5 -left-[7px] size-3 rounded-full border-2 border-paper ${bad ? "bg-flag" : "bg-ink"}`} />
              <a href={`#${event.id}`} className="flex flex-wrap justify-between gap-x-4 text-ink">
                <span className={bad ? "font-semibold text-flag" : ""}>{event.label}</span>
                <span className="tabular-nums">{formatDay(event.date)}</span>
              </a>
            </li>
          );
        })}
      </ol>
      {findings.some((f) => f.code === "DATE_ORDER") && (
        <p className="mt-3 text-sm text-flag">The estimate was written before the incident it is for.</p>
      )}
    </Panel>
  );
}

export function Amounts({ review: { claim, evidences, findings, result } }: { review: Review }) {
  const mismatch = findings.some((f) => f.code === "AMOUNT_MISMATCH");
  const rows = [
    { label: "Declared by claimant", value: claim?.declared_amount_eur, tone: mismatch ? "bg-flag" : "bg-ink" },
    { label: "Repair estimate", value: number(find(evidences, "ev-pdf-estimate-amount").amount_eur), tone: "bg-ink" },
    { label: "Deductible", value: number(find(evidences, "ev-policy-deductible").deductible_eur), tone: "bg-soft" },
    { label: "Payable", value: result.coverage_decision === "undetermined" ? undefined : result.eligible_amount_eur, tone: "bg-ok" },
  ];
  const max = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <Panel title="Amounts compared">
      <dl className="space-y-3">
        {rows.map((row) => (
          <div key={row.label}>
            <div className="flex justify-between gap-4 text-sm">
              <dt>{row.label}</dt>
              <dd className="font-semibold tabular-nums">
                {row.value === undefined ? <span className="font-normal text-soft">{row.label === "Payable" ? "Not decided" : "No record"}</span> : formatEuros(row.value)}
              </dd>
            </div>
            <div aria-hidden="true" className="mt-1 h-2 rounded-full bg-desk">
              <div className={`h-2 rounded-full ${row.tone}`} style={{ width: `${((row.value ?? 0) / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

export function FraudMeter({ review: { result, fraud_threshold: threshold } }: { review: Review }) {
  if (threshold === undefined) return null;
  if (result.fraud_risk === "unknown") {
    return (
      <Panel title="Fraud score">
        <p className="font-semibold">Risk unavailable</p>
        <p className="mt-1 text-sm text-soft">Evidence is missing or unreadable, so no risk level is given.</p>
      </Panel>
    );
  }
  const high = result.fraud_score >= threshold;
  return (
    <Panel title="Fraud score" note="A reason to look closer, not proof">
      <p className="text-3xl font-semibold tabular-nums">
        {formatScore(result.fraud_score)} <span className="text-base font-normal text-soft">out of 1</span>
      </p>
      <div aria-hidden="true" className="relative mt-3 h-3 rounded-full bg-desk">
        <div className={`h-3 rounded-full ${high ? "bg-flag" : "bg-ok"}`} style={{ width: `${result.fraud_score * 100}%` }} />
        <span className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ left: `${threshold * 100}%` }} />
      </div>
      <p className="mt-2 text-sm text-soft">
        Score threshold: {formatScore(threshold)}.{" "}
        {result.fraud_signals.length === 0 ? "No signal counts on this claim." : `${result.fraud_signals.length} signals count.`}
      </p>
      {result.fraud_signals.length > 0 && (
        <ul className="mt-3 space-y-2 text-sm">
          {result.fraud_signals.map((signal) => (
            <li key={signal} className="rounded-md bg-flag-bg px-3 py-2 break-words">
              {signal.replace(/^[A-Z_]+:\s*/, "").split(" [")[0]}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export function Sources({ review: { claim, evidences, findings, parts } }: { review: Review }) {
  const has = (...codes: string[]) => findings.some((f) => codes.includes(f.code));
  const date = text(find(evidences, "ev-pdf-estimate-date").date);
  const amount = number(find(evidences, "ev-pdf-estimate-amount").amount_eur);
  // A caption exists only on drawings: on a real photo a red area is paint or a lamp, not damage.
  const drawn = evidences.some((e) => e.attributes?.damage_detected === true && "caption" in e.attributes);
  const rows = [
    {
      what: "Date",
      cells: [claim ? `Incident ${formatDay(claim.incident_date)}` : undefined, date ? `Written ${formatDay(date)}` : undefined, undefined],
      conflict: has("DATE_ORDER", "OUT_OF_POLICY_DATES"),
    },
    {
      what: "Amount",
      cells: [claim ? formatEuros(claim.declared_amount_eur) : undefined, amount === undefined ? undefined : formatEuros(amount), undefined],
      conflict: has("AMOUNT_MISMATCH"),
    },
  ];
  // Records saved before this table have no parts: leave the row out rather than show false blanks.
  if (parts) {
    rows.push({
      what: "Part of the car",
      cells: [parts.form, parts.estimate, parts.picture || (drawn ? "Damage marked, part not named" : undefined)],
      conflict: has("ZONE_MISMATCH"),
    });
  }
  return (
    <Panel title="What each source says" note="A blank means the source does not say">
      <div className="-m-5 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-soft">
              {["", "Claim form", "Repair estimate", "Picture"].map((head) => (
                <th key={head} scope="col" className="px-4 py-2 font-medium">{head}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.what} className={row.conflict ? "bg-flag/5" : undefined}>
                <th scope="row" className="px-4 py-2.5 text-left font-medium">
                  {row.what}
                  {row.conflict && <span className="block text-xs font-semibold text-flag">Conflict</span>}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={index} className="px-4 py-2.5 tabular-nums first-letter:uppercase">{cell || ""}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
