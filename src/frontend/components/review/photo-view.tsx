"use client";

import { ImageOff, Sparkles } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useRef, useState, useTransition } from "react";
import { askAboutPhoto, type Opinion } from "@/app/reviews/actions";
import { Button } from "@/components/ui/button";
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

type PreviewProps = { source: string; alt: string; size: number[] | null; drawing?: boolean; children?: ReactNode };

export function PhotoPreview({ source, alt, size, drawing, children }: PreviewProps) {
  const [status, setStatus] = useState<"loading" | "loaded" | "failed">("loading");
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = image.current;
    if (element?.complete) setStatus(element.naturalWidth > 0 ? "loaded" : "failed");
  }, []);

  if (status === "failed") {
    return (
      <div className="flex min-h-32 items-center justify-center gap-2 rounded-lg bg-desk p-4 text-sm text-soft">
        <ImageOff aria-hidden="true" className="size-5 shrink-0" />
        Preview unavailable
      </div>
    );
  }

  return (
    <a href={source} target="_blank" rel="noopener" className="block rounded-lg border border-line bg-desk hover:border-link">
      <span className="sr-only">Open full size in a new tab</span>
      <span className={`relative mx-auto block max-w-full ${drawing ? "w-full max-w-md" : "w-fit"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={image}
          src={source}
          alt={alt}
          width={size?.[0]}
          height={size?.[1]}
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("failed")}
          className={`block h-auto max-w-full rounded-lg ${drawing ? "w-full" : "max-h-96 w-auto"}`}
        />
        {status === "loaded" && children}
      </span>
    </a>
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
      <PhotoPreview source={source} alt={alt} size={size}>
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
      </PhotoPreview>
      <figcaption className="mt-3 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p>
            {children}
            <span className="text-soft"> · Uploaded photo</span>
          </p>
          <p className="flex flex-wrap gap-3">
            {found && found.length > 0 && (
              <label className="flex min-h-9 cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={shown.ours} onChange={(e) => setShown({ ...shown, ours: e.target.checked })} />
                <Swatch colour={OURS} /> Local markings
              </label>
            )}
            {opinion?.damage.some((d) => d.bbox) && (
              <label className="flex min-h-9 cursor-pointer items-center gap-1.5">
                <input type="checkbox" checked={shown.gemini} onChange={(e) => setShown({ ...shown, gemini: e.target.checked })} />
                <Swatch colour={GEMINI} dashed /> Gemini markings
              </label>
            )}
          </p>
        </div>

        <details className="border-t border-line">
          <summary className="min-h-10 cursor-pointer py-2.5 font-semibold">Photo analysis</summary>
          <dl className="divide-y divide-line" aria-live="polite">
            <div className="pb-3">
              <dt className="flex items-center gap-2 font-semibold"><Swatch colour={OURS} />Local damage model</dt>
              <dd className="mt-1 text-soft">{model ? `${model} · checked when the claim arrived` : "Runs on this server"}</dd>
              <dd className="mt-2 break-words">
                {found ? (
                  found.length ? (
                    <ul className="space-y-1">
                      {found.map((s, i) => (
                        <li key={i}>
                          <span className="flex justify-between gap-3">
                            <span className="first-letter:uppercase">{s.label.replaceAll("_", " ")}</span>
                            <span className="font-medium tabular-nums">{formatPercent(s.score)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="font-medium">No area marked. Check the photo manually for damage.</p>
                  )
                ) : unavailable ? (
                  "The model did not return an answer."
                ) : (
                  "The local model is off."
                )}
                {found && <span className="mt-2 block text-soft">Missing or torn-off parts require a manual check.</span>}
              </dd>
            </div>
            <div className="pt-3">
              <dt className="flex items-center gap-2 font-semibold"><Swatch colour={GEMINI} dashed />Gemini</dt>
              {opinion && (
                <dd className="mt-1 break-words text-soft">
                  {opinion.model} · {opinion.trigger === "automatic" ? "asked automatically" : "asked by a reviewer"} · {when(opinion.asked_at)}
                </dd>
              )}
              <dd className="mt-2 min-w-0 break-words">
                {opinion ? (
                  <>
                    {opinion.damage.length ? (
                      <ul className="list-disc pl-5">
                        {opinion.damage.map((d, i) => (
                          <li key={i}>
                            <strong>{d.part}</strong> · {d.damage}
                            {d.sure != null && <span className="text-soft"> ({formatPercent(d.sure)} confidence reported)</span>}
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
                    <Button type="button" variant="outline" onClick={() => ask(false)} className="min-h-10 max-w-full cursor-pointer border-input px-3 text-left whitespace-normal">
                      <Sparkles aria-hidden="true" /> {problem ? "Try Gemini again" : "Ask Gemini about this photo"}
                    </Button>
                    <span className="mt-2 block text-soft">Sends this photo and the claimant&apos;s description to Google.</span>
                  </>
                ) : (
                  <span className="text-soft">Not set up.</span>
                )}
                {problem && <p className="mt-2 text-flag">{problem}</p>}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-soft">Reviewers assess these suggestions when deciding coverage and payment.</p>
        </details>
      </figcaption>
    </figure>
  );
}
