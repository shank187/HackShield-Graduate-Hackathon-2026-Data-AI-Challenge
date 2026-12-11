import { ArrowUpRight } from "lucide-react";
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
    <Panel title="Timeline">
      <ol>
        {events.map((event) => {
          const bad = flagged.has(event.id) && !event.label.startsWith("Policy");
          return (
            <li key={event.label} className="relative border-l-2 border-line pb-4 pl-5 last:border-transparent last:pb-0">
              <span aria-hidden="true" className={`absolute top-1.5 -left-[7px] size-3 rounded-full border-2 border-paper ${bad ? "bg-flag" : "bg-ink"}`} />
              <a href={`#${event.id}`} className="flex flex-wrap justify-between gap-x-3 text-sm text-ink hover:text-link">
                <span className={bad ? "font-semibold text-flag" : ""}>{event.label}</span>
                <time dateTime={event.date} className="tabular-nums">{formatDay(event.date)}</time>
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
    { label: "Declared by claimant", value: claim?.declared_amount_eur, source: "ev-form-declared-amount" },
    { label: "Repair estimate", value: number(find(evidences, "ev-pdf-estimate-amount").amount_eur), source: "ev-pdf-estimate-amount" },
    { label: "Deductible", value: number(find(evidences, "ev-policy-deductible").deductible_eur), source: "ev-policy-deductible" },
    { label: "System payable", value: result.coverage_decision === "undetermined" ? undefined : result.eligible_amount_eur, source: null },
  ];
  return (
    <Panel title="Amounts compared" flush>
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
            <dt className="text-soft">{row.label}</dt>
            <dd className={`font-semibold tabular-nums ${mismatch && row.source === "ev-form-declared-amount" ? "text-flag" : ""}`}>
              {row.value === undefined ? (
                <span className="font-normal text-soft">{row.source ? "No record" : "Not decided"}</span>
              ) : row.source && evidences.some((record) => record.evidence_id === row.source) ? (
                <a href={`#${row.source}`} className="inline-flex items-center gap-1 text-inherit underline">
                  {formatEuros(row.value)}<ArrowUpRight aria-hidden="true" className="size-3.5" />
                </a>
              ) : formatEuros(row.value)}
            </dd>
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
      <Panel title="System fraud risk">
        <p className="font-semibold">Risk unavailable</p>
        <p className="mt-1 text-sm text-soft">Evidence is missing or unreadable, so no risk level is given.</p>
      </Panel>
    );
  }
  const high = result.fraud_score >= threshold;
  return (
    <Panel title="System fraud risk" note={high ? "Review threshold met" : "Below review threshold"}>
      <p className="text-3xl font-semibold tabular-nums">
        {formatScore(result.fraud_score)} <span className="text-base font-normal text-soft">out of 1</span>
      </p>
      <div aria-hidden="true" className="relative mt-3 h-3 rounded-full bg-desk">
        <div className={`h-3 rounded-full ${high ? "bg-flag" : "bg-ok"}`} style={{ width: `${result.fraud_score * 100}%` }} />
        <span className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ left: `${threshold * 100}%` }} />
      </div>
      <p className="mt-2 text-sm text-soft">
        Review threshold {formatScore(threshold)}.{" "}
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
    <Panel title="Compare sources" flush>
      <div className="overflow-x-auto rounded-b-xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line text-left text-soft">
              <td />
              {["Claim form", "Repair estimate", "Photo"].map((head) => (
                <th key={head} scope="col" className="px-2.5 py-2.5 font-medium sm:px-5">{head}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.what} className={row.conflict ? "bg-flag/5" : undefined}>
                <th scope="row" className="px-2.5 py-2.5 text-left align-top font-medium sm:px-5">
                  {row.what}
                  {row.conflict && <span className="block text-xs font-semibold text-flag">Conflict</span>}
                </th>
                {row.cells.map((cell, index) => (
                  <td key={index} className="px-2.5 py-2.5 align-top tabular-nums first-letter:uppercase sm:px-5">
                    {cell || <><span aria-hidden="true" className="text-soft">—</span><span className="sr-only">No value in this source</span></>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
