"use client";

import { revalidateLogic, useForm } from "@tanstack/react-form";
import { QueryClient, QueryClientProvider, useMutation } from "@tanstack/react-query";
import { ArrowRight, CircleAlert, CircleCheck, FilePlus, KeyRound, Plus, RefreshCw, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { type CheckItem, type CheckState, FileCheck } from "@/components/file-check";
import { PolicyHelp } from "@/components/policy-help";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { type ClaimInput, type ClaimStatus, claimSchema, EMPTY_CLAIM, INCIDENT_TYPES, PHOTO_SLOTS } from "@/lib/claims";
import { cn } from "@/lib/utils";

export type Policy = { policy_id: string; product: string };

type FieldName = keyof ClaimInput;
type UploadField = (typeof PHOTO_SLOTS)[number][0] | "estimate";

class Refused extends Error {
  constructor(message: string, readonly fields: Partial<Record<FieldName, string>> = {}) {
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
  if (response.ok && typeof answer?.claim_id === "string") return answer as ClaimStatus;
  if (Array.isArray(answer?.detail)) {
    const fields = Object.fromEntries(
      answer.detail.flatMap((error: { loc?: string[]; msg?: string }) => {
        const field = error.loc?.at(-1);
        return field && Object.hasOwn(EMPTY_CLAIM, field) && error.msg ? [[field, error.msg]] : [];
      }),
    );
    if (Object.keys(fields).length) throw new Refused("Correct the highlighted fields and try again.", fields);
  }
  throw new Refused(typeof answer?.detail === "string" ? answer.detail : "We couldn’t send your claim. Try again.");
}

async function checkFiles(files: [string, File][], signal: AbortSignal): Promise<CheckItem[]> {
  const body = new FormData();
  for (const [name, file] of files) body.set(name, file);
  const response = await fetch("/api/claims/precheck", { method: "POST", body, signal });
  const answer = await response.json().catch(() => null);
  if (response.ok && Array.isArray(answer?.items)) return answer.items as CheckItem[];
  throw new Error("File check failed");
}

export function ClaimForm({ policies }: { policies: Policy[] }) {
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <Fields policies={policies} />
    </QueryClientProvider>
  );
}

const SELECT = "h-11 w-full min-w-0 rounded-lg border border-input bg-paper px-3 text-base text-ink invalid:text-soft disabled:opacity-60 aria-invalid:border-destructive [&_option]:text-ink";
const FILE_PICKER = "inline-flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-link transition-colors hover:bg-selected peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-link peer-disabled:pointer-events-none peer-disabled:opacity-60";
const SECTION_TITLE = "font-display text-2xl/8 font-semibold tracking-tight sm:text-[1.75rem]/9";
const SUBSECTION_TITLE = "text-base/6 font-semibold text-ink";
const WORK_AREA = "min-w-0 px-4 py-5 sm:p-6 xl:p-7";
const REQUIRED_DETAILS = ["policy_id", "incident_type", "incident_date", "declared_amount_eur", "description"] as const;

type ControlProps = {
  id: FieldName;
  name: FieldName;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
};
type FieldState = {
  value: string | File | null;
  change: (value: string | File | null) => void;
  blur: () => void;
};

function SectionProgress({ count, complete, children }: { count: number; complete: boolean; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm/5 tabular-nums", complete ? "text-ok" : "text-soft")}>
      {complete && <CircleCheck aria-hidden="true" className="size-4 shrink-0" />}
      <span><strong className="font-semibold">{count}</strong> {children}</span>
    </span>
  );
}

function Fields({ policies }: { policies: Policy[] }) {
  const router = useRouter();
  const formElement = useRef<HTMLFormElement>(null);
  const errorNotice = useRef<HTMLParagraphElement>(null);
  const [editedFields, setEditedFields] = useState<Partial<Record<FieldName, true>>>({});
  const [check, setCheck] = useState<CheckState>({ status: "idle" });
  const pendingCheck = useRef<AbortController>(null);
  const submission = useMutation({
    mutationFn: send,
    onSuccess: (claim) => router.push(`/claims/${encodeURIComponent(claim.claim_id)}`),
  });
  const refused = submission.error instanceof Refused ? submission.error : null;
  const serverFields = Object.keys(refused?.fields ?? {}) as FieldName[];
  const showSubmissionError = submission.error && (!serverFields.length || serverFields.some((name) => !editedFields[name]));

  const focusError = () => {
    const firstInvalid = formElement.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    (firstInvalid ?? errorNotice.current)?.focus();
  };

  const form = useForm({
    defaultValues: EMPTY_CLAIM,
    validationLogic: revalidateLogic(),
    validators: { onDynamic: claimSchema },
    onSubmit: ({ value }) => submission.mutate(value),
    onSubmitInvalid: () => requestAnimationFrame(focusError),
  });
  const busy = submission.isPending || submission.isSuccess;

  useEffect(() => {
    if (submission.error) focusError();
  }, [submission.error]);

  useEffect(() => () => pendingCheck.current?.abort(), []);

  function recheck() {
    pendingCheck.current?.abort();
    const files = Object.entries(form.state.values).filter(
      (entry): entry is [UploadField, File] => entry[1] instanceof File && claimSchema.shape[entry[0] as UploadField].safeParse(entry[1]).success,
    );
    if (files.length === 0) {
      setCheck({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    pendingCheck.current = controller;
    setCheck({ status: "checking" });
    const timeout = setTimeout(async () => {
      try {
        const items = await checkFiles(files, controller.signal);
        if (!controller.signal.aborted) setCheck({ status: "ready", items });
      } catch {
        if (!controller.signal.aborted) setCheck({ status: "failed" });
      }
    }, 350);
    controller.signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
  }

  function row(name: FieldName, label: ReactNode, control: (props: ControlProps, field: FieldState) => ReactNode, hint?: string) {
    return (
      <form.Field name={name}>
        {(field) => {
          const value = field.state.value;
          const fileValidation = value instanceof File ? claimSchema.shape[name].safeParse(value) : null;
          const local = field.state.meta.errors.find((error) => error?.message)?.message;
          const sizeError = fileValidation?.error?.issues[0]?.message;
          const message = local ?? sizeError ?? (editedFields[name] ? undefined : refused?.fields[name]);
          const describedBy = [hint && `${name}-hint`, message && `${name}-error`].filter(Boolean).join(" ");
          return (
            <div className="min-w-0">
              {label && <label htmlFor={name} className="mb-1.5 block text-sm/5 font-medium text-ink">{label}</label>}
              {control(
                { id: name, name, "aria-invalid": Boolean(message), "aria-describedby": describedBy || undefined },
                {
                  value,
                  change: (value) => {
                    if (refused?.fields[name]) setEditedFields((fields) => ({ ...fields, [name]: true }));
                    field.handleChange(value);
                  },
                  blur: field.handleBlur,
                },
              )}
              {hint && <p id={`${name}-hint`} className="mt-2 max-w-[58ch] text-sm/5 text-pretty text-soft">{hint}</p>}
              {message && <p id={`${name}-error`} className="mt-2 text-sm leading-5 font-medium text-flag">{message}</p>}
            </div>
          );
        }}
      </form.Field>
    );
  }

  function upload(name: UploadField, label: string, accept: string, hint?: string) {
    const isPhoto = name !== "estimate";
    return row(name, isPhoto ? null : (
      <span className={SUBSECTION_TITLE}>Repair estimate <span className="text-sm font-normal text-soft">(optional)</span></span>
    ), (props, field) => {
      const file = field.value instanceof File ? field.value : null;
      const subject = isPhoto ? `${label.toLowerCase()} photo` : "repair estimate";
      const pickLabel = `${file ? "Replace" : "Add"} ${subject}`;
      return (
        <>
          <div className={cn(
            "relative flex min-w-0 items-center rounded-lg border",
            file ? "bg-selected" : "bg-paper",
            props["aria-invalid"] ? "border-destructive" : "border-input",
          )}>
            <input
              {...props}
              type="file"
              accept={accept}
              aria-label={pickLabel}
              className="peer sr-only"
              onBlur={field.blur}
              onChange={(event) => {
                const selected = event.target.files?.[0];
                if (!selected) return;
                field.change(selected);
                recheck();
              }}
            />
            <label htmlFor={name} title={pickLabel} className={cn(FILE_PICKER, isPhoto && "min-h-14 justify-between")}>
              {isPhoto ? (
                <>
                  <span className="min-w-0">
                    <span className="block text-base/5 font-medium text-ink">{label}</span>
                    {file && <span className="block truncate text-sm/5 font-normal text-soft" title={file.name} dir="auto">{file.name}</span>}
                  </span>
                  {file
                    ? <RefreshCw aria-hidden="true" className="hidden size-4 shrink-0 sm:block" />
                    : <Plus aria-hidden="true" className="size-4 shrink-0" />}
                </>
              ) : (
                <>
                  <FilePlus aria-hidden="true" className="size-4 shrink-0" />
                  {file ? "Replace estimate" : "Add estimate"}
                </>
              )}
            </label>
            {file && (
              <button
                type="button"
                aria-label={`Remove ${subject}`}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-soft hover:bg-desk hover:text-ink disabled:opacity-60"
                onClick={(event) => {
                  const input = event.currentTarget.parentElement?.querySelector("input");
                  if (input) {
                    input.value = "";
                    input.focus();
                  }
                  field.change(null);
                  recheck();
                }}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            )}
          </div>
          {file && !isPhoto && (
            <p className="mt-1.5 truncate text-sm text-soft" title={file.name} dir="auto">
              {file.name}
            </p>
          )}
        </>
      );
    }, hint);
  }

  return (
    <div className="min-w-0">
      <form
        ref={formElement}
        noValidate
        className="min-w-0 rounded-2xl border border-line bg-paper"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          submission.reset();
          setEditedFields({});
          void form.handleSubmit();
        }}
      >
        <fieldset disabled={busy} className="min-w-0">
          <legend className="sr-only">Claim form</legend>
          <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[minmax(0,0.96fr)_minmax(0,1.04fr)]">
            <section aria-labelledby="incident-details" className={WORK_AREA}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line pb-3 sm:pb-4">
                <h2 id="incident-details" className={SECTION_TITLE}>Incident details</h2>
                <form.Subscribe selector={(state) => state.values}>
                  {(values) => {
                    const count = REQUIRED_DETAILS.filter((name) => claimSchema.shape[name].safeParse(values[name]).success).length;
                    return <SectionProgress count={count} complete={count === REQUIRED_DETAILS.length}>of {REQUIRED_DETAILS.length} entered</SectionProgress>;
                  }}
                </form.Subscribe>
              </div>
              <div className="mt-5 grid gap-4 min-[380px]:grid-cols-2">
                <div className="min-[380px]:col-span-2 sm:col-span-1 lg:max-xl:col-span-2">
                  {row("policy_id", "Policy", (props, field) => (
                    <select {...props} required className={SELECT} value={field.value as string} onBlur={field.blur} onChange={(event) => field.change(event.target.value)}>
                      <option value="">Choose a policy</option>
                      {policies.map(({ policy_id, product }) => (
                        <option key={policy_id} value={policy_id}>{policy_id} · {product}</option>
                      ))}
                    </select>
                  ))}
                </div>
                <div className="min-[380px]:col-span-2 sm:col-span-1 lg:max-xl:col-span-2">
                  {row("incident_type", "Incident type", (props, field) => (
                    <select {...props} required className={SELECT} value={field.value as string} onBlur={field.blur} onChange={(event) => field.change(event.target.value)}>
                      <option value="">Select incident type</option>
                      {INCIDENT_TYPES.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
                    </select>
                  ))}
                </div>
                {row("incident_date", "Date of incident", (props, field) => (
                  <Input {...props} type="date" required className="h-11 bg-paper px-2.5 md:px-3 md:text-base" value={field.value as string} onBlur={field.blur} onChange={(event) => field.change(event.target.value)} />
                ))}
                {row("declared_amount_eur", "Amount (€)", (props, field) => (
                  <Input {...props} required inputMode="decimal" autoComplete="off" placeholder="e.g. 1850.00" className="h-11 bg-paper px-3 tabular-nums md:text-base" value={field.value as string} onBlur={field.blur} onChange={(event) => field.change(event.target.value)} />
                ))}
                <div className="min-[380px]:col-span-2">
                  {row("description", "What happened?", (props, field) => (
                    <Textarea {...props} required rows={3} maxLength={2000} className="min-h-20 bg-paper px-3 sm:min-h-24 md:text-base xl:min-h-36" value={field.value as string} onBlur={field.blur} onChange={(event) => field.change(event.target.value)} />
                  ), "Include where it happened and which parts were damaged.")}
                </div>
              </div>
            </section>

            <section aria-labelledby="attachments" className={cn(WORK_AREA, "border-t border-line lg:rounded-tr-2xl lg:border-t-0 lg:border-l lg:bg-desk/55")}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-line pb-3 sm:pb-4">
                <h2 id="attachments" className={SECTION_TITLE}>Attachments</h2>
                <form.Subscribe selector={(state) => state.values}>
                  {(values) => {
                    const count = PHOTO_SLOTS.filter(([name]) => values[name] && claimSchema.shape[name].safeParse(values[name]).success).length;
                    return <SectionProgress count={count} complete={count > 0}>{count === 1 ? "photo" : "photos"} attached</SectionProgress>;
                  }}
                </form.Subscribe>
              </div>
              <fieldset aria-describedby="photo-guidance" className="mt-5 min-w-0">
                <legend className={SUBSECTION_TITLE}>Damage photos</legend>
                <p id="photo-guidance" className="mt-1 max-w-[58ch] text-sm/5 text-pretty text-soft">
                  Add at least one JPG or PNG, up to 5 MB each. A close-up and a view of the whole car help the reviewer.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 xl:grid-cols-3">
                  {PHOTO_SLOTS.map(([name, label]) => (
                    <div key={name} className="min-w-0">{upload(name, label, ".jpg,.jpeg,.png,image/jpeg,image/png")}</div>
                  ))}
                </div>
              </fieldset>
              <div className="mt-5 border-t border-line pt-4">
                {upload("estimate", "Repair estimate", ".pdf,.txt,application/pdf,text/plain",
                  "Add a typed PDF or text file up to 5 MB with the estimate date and total. A claim handler reviews claims sent without an estimate.")}
              </div>
              <FileCheck state={check} onRetry={recheck} />
            </section>
          </div>

          <div className="rounded-b-2xl border-t border-line bg-desk/35 px-4 py-4 sm:px-6 xl:px-7">
            {showSubmissionError && (
              <p ref={errorNotice} tabIndex={-1} role="alert" className="mb-4 flex items-start gap-2 rounded-lg bg-flag-bg px-3 py-2.5 text-sm text-flag">
                <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                {refused?.message ?? "Check your connection and try sending your claim again."}
              </p>
            )}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 items-start gap-2.5">
                <KeyRound aria-hidden="true" className="mt-1 size-4 shrink-0 text-link" />
                <div>
                  <h2 className="text-sm/5 font-semibold">After you send</h2>
                  <p className="mt-0.5 max-w-[58ch] text-sm/5 text-pretty text-soft">
                    Save your claim reference and access code to follow the claim on another device.
                  </p>
                </div>
              </div>
              <Button type="submit" size="lg" disabled={busy} className="h-11 w-full gap-2 px-4 text-base sm:w-auto">
                {submission.isSuccess ? "Opening claim…" : submission.isPending ? "Sending claim…" : "Send claim"}
                {!busy && <ArrowRight aria-hidden="true" className="size-4" />}
              </Button>
            </div>
            <span aria-live="polite" className="sr-only">
              {submission.isSuccess ? "Claim sent. Opening claim status." : submission.isPending ? "Sending your claim." : ""}
            </span>
          </div>
        </fieldset>
      </form>

      <aside aria-label="Policy help" className="mt-4 min-w-0 lg:ml-auto lg:max-w-[52%]">
        <PolicyHelp />
      </aside>
    </div>
  );
}
