import { ImageOff, Scan } from "lucide-react";
import { evidenceLabel } from "@/lib/describe";
import type { Evidence, Review } from "@/lib/types";
import { Panel } from "./panel";
import { PhotoPreview, PhotoView, type Suggestion } from "./photo-view";

const numbers = (value: unknown, length: number) =>
  Array.isArray(value) && value.length === length && value.every((v) => typeof v === "number") ? (value as number[]) : null;

// What the optional damage model answered for a real photo, or null when it did not look.
const suggestions = (value: unknown): Suggestion[] | null =>
  Array.isArray(value)
    ? (value as Suggestion[]).filter((s) => typeof s?.label === "string" && typeof s.score === "number" && numbers(s.bbox, 4))
    : null;

// The picture the reader saw, with the area it found drawn on top and what that means.
function Picture({ picture, claimId, review }: { picture: Evidence; claimId: string; review: Review }) {
  const name = picture.source_ref?.split("#")[0].replace(/\.[^.]+$/, "");
  const uploaded = /\.(jpe?g|png)(#|$)/i.test(picture.source_ref ?? "");
  // On a real photo a colour match is paint or a lamp, not damage, so nothing is drawn on it.
  const box = uploaded ? null : numbers(picture.attributes?.bbox, 4);
  const found = uploaded ? suggestions(picture.attributes?.detections) : null;
  const unavailable = picture.attributes?.detections_state === "unavailable";
  const size = numbers(picture.attributes?.image_size, 2);
  const source = `/reviews/${claimId}/preview/${name}`;
  const stroke = size ? size[0] / 160 : 1;
  const label = evidenceLabel(picture.evidence_id);

  if (uploaded && name) {
    return (
      <PhotoView
        claimId={claimId}
        name={name}
        alt={picture.claim}
        size={size}
        found={found}
        unavailable={unavailable}
        model={found ? String(picture.attributes?.model) : ""}
        kept={review.photo_opinions?.[name] ?? null}
        gemini={Boolean(review.gemini)}
      >
        <a href={`#${picture.evidence_id}`} className="font-medium underline">{label}</a>
      </PhotoView>
    );
  }

  return (
    <figure>
      <PhotoPreview source={source} alt={picture.claim} size={size} drawing>
        {box && size && (
          <svg viewBox={`0 0 ${size[0]} ${size[1]}`} aria-hidden="true" className="absolute inset-0 h-full w-full">
            <rect x={box[0]} y={box[1]} width={box[2]} height={box[3]} fill="var(--color-mark)" fillOpacity="0.18" stroke="var(--color-highlight)" strokeWidth={stroke * 1.5} />
            <rect x={box[0]} y={Math.max(0, box[1] - stroke * 9)} width={stroke * 50} height={stroke * 9} fill="var(--color-highlight)" />
            <text x={box[0] + stroke * 2} y={Math.max(0, box[1] - stroke * 9) + stroke * 6.5} fontSize={stroke * 6} fontWeight="600" fill="var(--color-ink)">
              Damage mark
            </text>
          </svg>
        )}
      </PhotoPreview>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <p><a href={`#${picture.evidence_id}`} className="font-medium underline">{label}</a> <span className="text-soft">· SVG drawing</span></p>
        <p className="flex items-center gap-1.5 text-soft">
          {box && <Scan aria-hidden="true" className="size-4" />}
          {box ? "Damage area marked" : "No area marked"}
        </p>
      </figcaption>
    </figure>
  );
}

export function Photos({ review }: { review: Review }) {
  const { evidences, result } = review;
  const pictures = evidences.filter((e) => e.source_type === "image" && !e.evidence_id.startsWith("ev-error-"));
  if (pictures.length === 0) {
    const broken = evidences.find((e) => e.source_type === "image");
    return (
      <Panel id="photos" title="Photo evidence">
        <div className="flex items-start gap-3 rounded-lg bg-desk px-4 py-5">
          <ImageOff aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-soft" />
          <div>
            <p className="font-medium">{broken ? "Photo could not be read" : "No photo attached"}</p>
            {broken && <p className="mt-1 text-sm"><a href={`#${broken.evidence_id}`} className="underline">See the evidence record</a></p>}
          </div>
        </div>
      </Panel>
    );
  }
  return (
    <Panel id="photos" title="Photo evidence" note={pictures.length > 1 ? `${pictures.length} images` : undefined}>
      <ul className="grid items-start gap-x-4 gap-y-6 sm:grid-cols-2 [&>li:only-child]:col-span-full">
        {pictures.map((picture) => (
          <li key={picture.evidence_id}>
            <Picture picture={picture} claimId={result.claim_id} review={review} />
          </li>
        ))}
      </ul>
    </Panel>
  );
}
