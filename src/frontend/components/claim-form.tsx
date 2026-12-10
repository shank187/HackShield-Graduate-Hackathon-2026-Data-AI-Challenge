"use client";

import { useForm } from "@tanstack/react-form";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { type CheckItem, FileCheck } from "@/components/file-check";
import { PolicyHelp } from "@/components/policy-help";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type ClaimInput, type ClaimStatus, claimSchema, EMPTY_CLAIM, INCIDENT_TYPES, PHOTO_SLOTS } from "@/lib/claims";

export type Policy = { policy_id: string; product: string };

// What the server refused: a message for the whole form, and messages by field.
class Refused extends Error {
  constructor(message: string, readonly fields: Record<string, string> = {}) {
    super(message);
  }
}

async function send(claim: ClaimInput): Promise<ClaimStatus> {
  const body = new FormData();
  for (const [name, value] of Object.entries(claim)) {
    if (value === null) continue;
    body.set(name, name === "declared_amount_eur" ? String(value).trim().replace(",", ".") : value);
  }
  const response = await fetch("/api/claims", { method: "POST", body });
  const answer = await response.json().catch(() => null);
  if (response.ok && answer) return answer as ClaimStatus;
  if (Array.isArray(answer?.detail)) {
    const fields = Object.fromEntries(answer.detail.map((e: { loc: string[]; msg: string }) => [e.loc.at(-1), e.msg]));
    throw new Refused("The claim was not sent. Correct the marked fields.", fields);
  }
  throw new Refused(typeof answer?.detail === "string" ? answer.detail : "The claim was not sent. Try again.");
}

// The server reads the chosen files and says what to fix. Nothing is stored.
async function checkFiles(files: [string, File][]): Promise<CheckItem[]> {
  const body = new FormData();
  for (const [name, file] of files) body.set(name, file);
  const response = await fetch("/api/claims/precheck", { method: "POST", body });
  const answer = await response.json().catch(() => null);
  if (response.ok && Array.isArray(answer?.items)) return answer.items as CheckItem[];
  throw new Error("not checked");
}

export function ClaimForm({ policies }: { policies: Policy[] }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Fields policies={policies} />
    </QueryClientProvider>
  );
}

const SELECT = "h-10 w-full rounded-lg border border-input bg-paper px-2.5 text-base aria-invalid:border-destructive";

function Fields({ policies }: { policies: Policy[] }) {
  const router = useRouter();
  const submission = useMutation({ mutationFn: send, onSuccess: (claim) => router.push(`/claims/${claim.claim_id}`) });
  const refused = submission.error instanceof Refused ? submission.error : null;
  const form = useForm({
    defaultValues: EMPTY_CLAIM,
    validators: { onSubmit: claimSchema },
    onSubmit: ({ value }) => submission.mutate(value),
    onSubmitInvalid: () => {
      requestAnimationFrame(() => document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus());
    },
  });
  const busy = submission.isPending || submission.isSuccess;
  const check = useMutation({ mutationFn: checkFiles });
  const recheck = () => {
    const files = Object.entries(form.state.values).filter((entry): entry is [string, File] => entry[1] instanceof File);
    if (files.length) check.mutate(files);
    else check.reset();
  };

  // The label, the control and its message, wired together for screen readers.
  function row(
    name: keyof ClaimInput,
    label: string,
    control: (props: { id: string; "aria-invalid": boolean; "aria-describedby"?: string }, field: FieldState) => ReactNode,
    hint?: string,
  ) {
    return (
      <form.Field name={name}>
        {(field) => {
          const local = field.state.meta.errors.map((e) => (e as { message?: string } | undefined)?.message).find(Boolean);
          const message = local ?? refused?.fields[name];
          const described = [hint && `${name}-hint`, message && `${name}-error`].filter(Boolean).join(" ");
          return (
            <div>
              <label htmlFor={name} className="mb-1 block text-sm font-medium">
                {label}
              </label>
              {control(
                { id: name, "aria-invalid": Boolean(message), "aria-describedby": described || undefined },
                { value: field.state.value, change: (value) => field.handleChange(value as never) },
              )}
              {hint && (
                <p id={`${name}-hint`} className="mt-1 text-sm text-soft">
                  {hint}
                </p>
              )}
              {message && (
                <p id={`${name}-error`} className="mt-1 text-sm text-flag">
                  {message}
                </p>
              )}
            </div>
          );
        }}
      </form.Field>
    );
  }

  const upload = (name: keyof ClaimInput, label: string, accept: string, hint?: string) =>
    row(
      name,
      label,
      (props, field) => (
        <Input
          {...props}
          type="file"
          accept={accept}
          className="h-auto bg-paper py-2"
          onChange={(event) => {
            field.change(event.target.files?.[0] ?? null);
            recheck();
          }}
        />
      ),
      hint,
    );

  return (
    <form
      noValidate
      className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-x-8"
      onSubmit={(event) => {
        event.preventDefault();
        submission.reset();
        void form.handleSubmit();
      }}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
        <div className="grid gap-4 sm:grid-cols-2">
          {row("policy_id", "Policy", (props, field) => (
            <select {...props} className={SELECT} value={field.value as string} onChange={(e) => field.change(e.target.value)}>
              <option value="">Choose a policy</option>
              {policies.map((p) => (
                <option key={p.policy_id} value={p.policy_id}>
                  {p.policy_id} ({p.product})
                </option>
              ))}
            </select>
          ))}
          {row("incident_type", "What happened", (props, field) => (
            <select {...props} className={SELECT} value={field.value as string} onChange={(e) => field.change(e.target.value)}>
              <option value="">Choose one</option>
              {INCIDENT_TYPES.map(([value, text]) => (
                <option key={value} value={value}>
                  {text}
                </option>
              ))}
            </select>
          ))}
          {row("incident_date", "Date of the incident", (props, field) => (
            <Input {...props} type="date" className="h-10 bg-paper" value={field.value as string} onChange={(e) => field.change(e.target.value)} />
          ))}
          {row("declared_amount_eur", "Amount you are claiming, in euros", (props, field) => (
            <Input {...props} inputMode="decimal" autoComplete="off" className="h-10 bg-paper" value={field.value as string} onChange={(e) => field.change(e.target.value)} />
          ))}
        </div>
        {row("description", "Description", (props, field) => (
          <Textarea {...props} rows={4} className="bg-paper" value={field.value as string} onChange={(e) => field.change(e.target.value)} />
        ))}

        <fieldset>
          <legend className="text-lg font-semibold">Photos of the damage</legend>
          <p className="mb-3 text-sm text-soft">At least one, one per view, 5 MB each at most: JPG or PNG.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {PHOTO_SLOTS.map(([name, label]) => (
              <div key={name}>{upload(name, label, ".jpg,.jpeg,.png")}</div>
            ))}
          </div>
        </fieldset>

        {upload("estimate", "Repair estimate", ".pdf,.txt", "PDF or text file. Without it, a person reviews your claim.")}
      </fieldset>
      {/* Beside the form on a wide screen, so it guides while the files are chosen. */}
      <div className="lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto lg:col-start-2 lg:row-span-3 lg:row-start-1">
        <FileCheck items={check.data ?? null} checking={check.isPending} failed={check.isError} />
        <PolicyHelp />
      </div>
      <Button type="submit" size="lg" disabled={busy} className="h-11 justify-self-start px-5 text-base lg:col-start-1">
        {busy ? "Sending…" : "Send claim"}
      </Button>
      {submission.error && (
        <p role="alert" className="rounded-lg bg-flag-bg p-4 text-flag lg:col-start-1">
          {refused ? refused.message : "The claim was not sent. Check your connection and try again."}
        </p>
      )}
    </form>
  );
}

type FieldState = { value: unknown; change: (value: string | File | null) => void };
