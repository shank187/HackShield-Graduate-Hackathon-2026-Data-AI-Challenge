import { evidenceLabel } from "@/lib/describe";
import { formatPercent } from "@/lib/format";
import type { Evidence, Review } from "@/lib/types";
import { Panel } from "./panel";

const numbers = (value: unknown, length: number) =>
  Array.isArray(value) && value.length === length && value.every((v) => typeof v === "number") ? (value as number[]) : null;

type Suggestion = { label: string; score: number; bbox: number[] };

// What the optional damage model answered for a real photo, or null when it did not look.
const suggestions = (value: unknown): Suggestion[] | null =>
  Array.isArray(value)
    ? (value as Suggestion[]).filter((s) => typeof s?.label === "string" && typeof s.score === "number" && numbers(s.bbox, 4))
    : null;

const named = ({ label, score }: Suggestion) => `${label.replaceAll("_", " ")} ${formatPercent(score)}`;

// A label sits above its box. One that would cover an earlier label moves down until it is readable.
function placeLabels(found: Suggestion[], stroke: number, imageWidth: number) {
  const height = stroke * 6;
  const placed: { x: number; y: number; width: number; text: string; bbox: number[] }[] = [];
  for (const suggestion of found) {
    const text = named(suggestion);
    const width = stroke * (text.length * 2.9 + 3);
    const x = Math.max(0, Math.min(suggestion.bbox[0], imageWidth - width));
    let y = Math.max(0, suggestion.bbox[1] - height);
    while (placed.some((p) => x < p.x + p.width && p.x < x + width && Math.abs(y - p.y) < height)) y += height;
    placed.push({ x, y, width, text, bbox: suggestion.bbox });
  }
  return placed;
}

// The picture the reader saw, with the area it found drawn on top and what that means.
function Picture({ picture, claimId }: { picture: Evidence; claimId: string }) {
  const name = picture.source_ref?.split("#")[0].replace(/\.[^.]+$/, "");
  const uploaded = /\.(jpe?g|png)(#|$)/i.test(picture.source_ref ?? "");
  // On a real photo a colour match is paint or a lamp, not damage, so nothing is drawn on it.
  const box = uploaded ? null : numbers(picture.attributes?.bbox, 4);
  const found = uploaded ? suggestions(picture.attributes?.detections) : null;
  const unavailable = picture.attributes?.detections_state === "unavailable";
  const size = numbers(picture.attributes?.image_size, 2);
  const ratio = picture.attributes?.area_ratio;
  const share = typeof ratio === "number" ? formatPercent(ratio) : null;
  const source = `/reviews/${claimId}/preview/${name}`;
  // A tall photo is shown smaller, so lines and labels grow with its height too.
  const stroke = size ? Math.max(size[0] / 160, uploaded ? size[1] / 105 : 0) : 1;

  return (
    <figure>
      <a href={source} target="_blank" rel="noopener" className="block rounded-lg border border-line bg-desk">
        {/* The wrapper takes the picture's own shape, so the box stays on the right pixels. */}
        <span className={`relative mx-auto block ${uploaded ? "w-fit max-w-full" : "max-w-md"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={source} alt={picture.claim} className={uploaded ? "block max-h-96 w-auto max-w-full" : "block w-full"} />
          {box && size && (
            <svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-hidden="true" className="absolute inset-0 h-full w-full">
              <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} fill="var(--color-mark)" fillOpacity="0.18" stroke="var(--color-highlight)" strokeWidth={stroke * 1.5} />
              <rect x={box[0]} y={Math.max(0, box[1] - stroke * 9)} width={stroke * 50} height={stroke * 9} fill="var(--color-highlight)" />
              <text x={box[0] + stroke * 2} y={Math.max(0, box[1] - stroke * 9) + stroke * 6.5} fontSize={stroke * 6} fontWeight="600" fill="var(--color-ink)">
                Damage mark
              </text>
            </svg>
          )}
          {size && found && found.length > 0 && (
            <svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-hidden="true" className="absolute inset-0 h-full w-full">
              {placeLabels(found, stroke, size[0]).map(({ bbox: [x, y, width, height] }, index) => (
                <rect key={index} x={x} y={y} width={width} height={height} fill="none" stroke="var(--color-highlight)" strokeWidth={stroke} />
              ))}
              {placeLabels(found, stroke, size[0]).map(({ x, y, width, text }, index) => (
                <g key={index}>
                  <rect x={x} y={y} width={width} height={stroke * 6} fill="var(--color-highlight)" />
                  <text x={x + stroke * 1.5} y={y + stroke * 4.5} fontSize={stroke * 4.5} fontWeight="600" fill="var(--color-ink)">
                    {text}
                  </text>
                </g>
              ))}
            </svg>
          )}
        </span>
      </a>
      <figcaption className="mt-3">
        <p>
          <a href={`#${picture.evidence_id}`} className="font-semibold">{evidenceLabel(picture.evidence_id)}</a>
          <span className="text-soft">{uploaded ? " (uploaded photo)" : " (synthetic drawing)"}</span>
        </p>
        {uploaded && found ? (
          <>
            <p className="mt-1">
              {found.length ? (
                <>
                  <strong>A damage model suggests:</strong> {found.map(named).join(", ")}.
                </>
              ) : (
                <strong className="text-flag">The model marked nothing. This does not mean the car is undamaged: it can miss obvious damage.</strong>
              )}
            </p>
            <p className="mt-1 text-soft">
              It knows dents, scratches, cracks, broken glass, broken lamps and flat tyres. A missing or torn-off part is not one of them. This is a
              suggestion for you and is not used in the decision.
            </p>
            <p className="mt-1 text-sm text-soft">Model: {String(picture.attributes?.model)}.</p>
          </>
        ) : uploaded ? (
          <>
            <p className="mt-1">
              <strong>{unavailable ? "The damage model did not answer." : "Not analysed for damage."}</strong> Look at the photo and judge it yourself.
            </p>
            <p className="mt-1 text-soft">Our own reader only understands the synthetic drawings.</p>
          </>
        ) : (
          <>
            <p className="mt-1">
              <strong>Highlighted:</strong> {box ? `the marked damage zone${share ? `, ${share} of the picture` : ""}` : "nothing, the drawing has no damage mark"}. Reader confidence {formatPercent(picture.confidence)}.
            </p>
            <p className="mt-1 text-soft">The reader looks for the red marking used on our synthetic drawings.</p>
          </>
        )}
      </figcaption>
    </figure>
  );
}

export function Photos({ review: { evidences, result } }: { review: Review }) {
  const pictures = evidences.filter((e) => e.source_type === "image" && !e.evidence_id.startsWith("ev-error-"));
  if (pictures.length === 0) {
    const broken = evidences.find((e) => e.source_type === "image");
    return (
      <Panel title="Pictures">
        <p className="font-semibold text-flag">{broken ? "Photo could not be read" : "No photo attached"}</p>
        {broken && <p className="mt-1"><a href={`#${broken.evidence_id}`}>See what went wrong</a></p>}
      </Panel>
    );
  }
  return (
    <Panel title="Pictures" note="Click a picture to open it full size">
      <ul className="grid items-start gap-6 md:grid-cols-2 [&>li:only-child]:col-span-full">
        {pictures.map((picture) => (
          <li key={picture.evidence_id}>
            <Picture picture={picture} claimId={result.claim_id} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
