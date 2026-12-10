"use client";

import { ScanSearch, Sparkles } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { askAboutPhoto, type Opinion } from "@/app/reviews/actions";
import { formatPercent } from "@/lib/format";

export type Suggestion = { label: string; score: number; bbox: number[] };

type Box = { text: string; bbox: number[]; colour: string; dashed: boolean };

const OURS = "var(--color-highlight)";
const GEMINI = "var(--color-highlight-2)";

const MATCHES = {
  yes: "It fits the claimant's description.",
  no: "It does not seem to fit the claimant's description. Check this yourself.",
  cannot_tell: "It cannot tell whether this fits the description.",
};

const named = ({ label, score }: Suggestion) => `${label.replaceAll("_", " ")} ${formatPercent(score)}`;
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC";

// A label sits above its box. One that would cover an earlier label moves down until it is readable.
function placeLabels(boxes: Box[], stroke: number, imageWidth: number) {
  const height = stroke * 6;
  const placed: (Box & { x: number; y: number; width: number })[] = [];
  for (const box of boxes) {
    const width = stroke * (box.text.length * 2.7 + 3);
    const x = Math.max(0, Math.min(box.bbox[0], imageWidth - width));
    let y = Math.max(0, box.bbox[1] - height);
    while (placed.some((p) => x < p.x + p.width && p.x < x + width && Math.abs(y - p.y) < height)) y += height;
    placed.push({ ...box, x, y, width });
  }
  return placed;
}

function Swatch({ colour, dashed }: { colour: string; dashed?: boolean }) {
  return <span aria-hidden="true" className={`inline-block h-3 w-4 shrink-0 rounded-sm border-2 border-ink/60 ${dashed ? "border-dashed" : ""}`} style={{ background: colour }} />;
}

// One header for each reader of a photo: its mark in the colour of its boxes, what it is, where it
// runs and what it concluded. These are our own marks, not a company's logo.
function Reader({ icon: Icon, colour, name, detail, where, status, alert }: { icon: typeof ScanSearch; colour: string; name: string; detail: string; where: string; status: string; alert?: boolean }) {
  return (
    <>
      <dt className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg text-ink" style={{ background: colour }}>
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold">{name}</span>
          <span className="block text-xs break-words text-soft">{detail}</span>
        </span>
      </dt>
      <dd className="mt-2 flex flex-wrap gap-1.5 text-xs font-medium">
        <span className="rounded-full bg-desk px-2 py-0.5">{where}</span>
        <span className={`rounded-full px-2 py-0.5 ${alert ? "bg-flag-bg text-flag" : status.startsWith("Not ") || status === "Off" ? "bg-desk text-soft" : "bg-ok-bg text-ok"}`}>{status}</span>
      </dd>
    </>
  );
}

type Props = {
  claimId: string;
  name: string;
  alt: string;
  size: number[] | null;
  found: Suggestion[] | null; // our model's boxes, or null when it did not look
  unavailable: boolean;
  model: string;
  kept: Opinion | null; // Gemini's logged answer for this photo
  gemini: boolean; // a Gemini model is set up
  children: ReactNode; // the evidence link
};

// An uploaded photo, what each model marked on it, and a record of who looked.
export function PhotoView({ claimId, name, alt, size, found, unavailable, model, kept, gemini, children }: Props) {
  const [opinion, setOpinion] = useState<Opinion | null>(kept);
  const [problem, setProblem] = useState("");
  const [shown, setShown] = useState({ ours: true, gemini: true });
  const [busy, start] = useTransition();
  const tried = useRef(false);
  const missed = found?.length === 0;

  const ask = useCallback(
    (automatic: boolean) =>
      start(async () => {
        setProblem("");
        const answer = await askAboutPhoto(claimId, name, automatic).catch(() => "Gemini did not answer. Try again.");
        if (typeof answer === "string") setProblem(answer);
        else setOpinion(answer);
      }),
    [claimId, name],
  );

  // The cascade: Gemini is asked by itself only when our model marked nothing, once per photo.
  useEffect(() => {
    if (!gemini || !missed || opinion || tried.current) return;
    tried.current = true;
    ask(true);
  }, [gemini, missed, opinion, ask]);

  const source = `/reviews/${claimId}/preview/${name}`;
  const stroke = size ? Math.max(size[0] / 160, size[1] / 105) : 1;
  const boxes: Box[] = [
    ...(shown.ours ? (found ?? []).map((s) => ({ text: named(s), bbox: s.bbox, colour: OURS, dashed: false })) : []),
    ...(shown.gemini
      ? (opinion?.damage ?? []).flatMap((d) => (d.bbox ? [{ text: `${d.part.slice(0, 26)}${d.sure == null ? "" : ` ${formatPercent(d.sure)}`}`, bbox: d.bbox, colour: GEMINI, dashed: true }] : []))
      : []),
  ];
  const placed = size ? placeLabels(boxes, stroke, size[0]) : [];

  return (
    <figure>
      <a href={source} target="_blank" rel="noopener" className="block rounded-lg border border-line bg-desk">
        <span className="relative mx-auto block w-fit max-w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={source} alt={alt} className="block max-h-96 w-auto max-w-full" />
          {size && placed.length > 0 && (
            <svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-hidden="true" className="absolute inset-0 h-full w-full">
              {placed.map(({ bbox: [x, y, width, height], colour, dashed }, i) => (
                <rect key={i} x={x} y={y} width={width} height={height} fill="none" stroke={colour} strokeWidth={stroke} strokeDasharray={dashed ? `${stroke * 3} ${stroke * 1.5}` : undefined} />
              ))}
              {placed.map(({ x, y, width, text, colour }, i) => (
                <g key={i}>
                  <rect x={x} y={y} width={width} height={stroke * 6} fill={colour} />
                  <text x={x + stroke * 1.5} y={y + stroke * 4.5} fontSize={stroke * 4.5} fontWeight="600" fill="var(--color-ink)">
                    {text}
                  </text>
                </g>
              ))}
            </svg>
          )}
        </span>
      </a>
      <figcaption className="mt-3 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            {children}
            <span className="text-soft"> (uploaded photo)</span>
          </p>
          <p className="flex flex-wrap gap-3">
            {found && found.length > 0 && (
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={shown.ours} onChange={(e) => setShown({ ...shown, ours: e.target.checked })} />
                <Swatch colour={OURS} /> Our model
              </label>
            )}
            {opinion?.damage.some((d) => d.bbox) && (
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={shown.gemini} onChange={(e) => setShown({ ...shown, gemini: e.target.checked })} />
                <Swatch colour={GEMINI} dashed /> Gemini
              </label>
            )}
          </p>
        </div>

        <section aria-label="Who looked at this photo" aria-live="polite" className="rounded-lg border border-line">
          <h3 className="border-b border-line px-3 py-2 font-semibold">Who looked at this photo</h3>
          <dl className="grid gap-px overflow-hidden rounded-b-lg bg-line md:grid-cols-2">
            <div className="bg-paper p-3">
              <Reader
                icon={ScanSearch}
                colour={OURS}
                name="Our damage model"
                detail={model ? `${model}, when the claim arrived` : "Local detector"}
                where="Runs on our server"
                status={found ? (found.length ? `${found.length} marked` : "Nothing marked") : unavailable ? "No answer" : "Off"}
                alert={Boolean(found && !found.length) || unavailable}
              />
              <dd className="mt-2">
                {found ? (
                  found.length ? (
                    <ul className="space-y-2">
                      {found.map((s, i) => (
                        <li key={i}>
                          <span className="flex justify-between gap-3">
                            <span className="first-letter:uppercase">{s.label.replaceAll("_", " ")}</span>
                            <span className="font-medium tabular-nums">{formatPercent(s.score)}</span>
                          </span>
                          <span aria-hidden="true" className="mt-1 block h-1.5 rounded-full bg-desk">
                            <span className="block h-1.5 rounded-full" style={{ width: `${s.score * 100}%`, background: OURS }} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <strong className="text-flag">Marked nothing. This does not mean there is no damage.</strong>
                  )
                ) : unavailable ? (
                  "Did not answer."
                ) : (
                  "Not switched on."
                )}
                {found && <span className="mt-2 block text-xs text-soft">It cannot see missing or torn-off parts.</span>}
              </dd>
            </div>
            <div className="bg-paper p-3">
              <Reader
                icon={Sparkles}
                colour={GEMINI}
                name="Gemini"
                detail={opinion ? `${opinion.model}, ${opinion.trigger === "automatic" ? "asked automatically" : "asked by a reviewer"}, ${when(opinion.asked_at)}` : "Google's model, asked only when needed"}
                where="Runs at Google"
                status={opinion ? (opinion.matches_description === "no" ? "Does not match the description" : `${opinion.damage.length} found`) : busy ? "Looking…" : "Not asked"}
                alert={opinion?.matches_description === "no"}
              />
              <dd className="mt-3">
                {opinion ? (
                  <>
                    {opinion.damage.length ? (
                      <ul className="list-disc pl-5">
                        {opinion.damage.map((d, i) => (
                          <li key={i}>
                            <strong>{d.part}:</strong> {d.damage}
                            {d.sure != null && <span className="text-soft"> ({formatPercent(d.sure)} sure, by its own account)</span>}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      "No damage it can point to."
                    )}
                    <p className={`mt-1 ${opinion.matches_description === "no" ? "font-semibold text-flag" : ""}`}>{MATCHES[opinion.matches_description] ?? MATCHES.cannot_tell}</p>
                  </>
                ) : busy ? (
                  <span className="text-soft">Looking at the photo…</span>
                ) : gemini ? (
                  <>
                    <button type="button" onClick={() => ask(false)} className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground hover:bg-primary/90">
                      <Sparkles aria-hidden="true" className="size-4" /> Ask Gemini about this photo
                    </button>
                    <span className="mt-1 block text-soft">Sends this photo and the claimant&apos;s description to Google.</span>
                  </>
                ) : (
                  <span className="text-soft">Not set up.</span>
                )}
                {problem && <p className="mt-1 text-flag">{problem}</p>}
              </dd>
            </div>
          </dl>
        </section>
        <p className="text-soft">Suggestions only. Neither model changes the decision or the amount.</p>
      </figcaption>
    </figure>
  );
}
