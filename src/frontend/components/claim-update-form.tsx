"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const FILE_LIMIT = 5 * 1024 * 1024;
const FILE_INPUT_CLASS = "h-11 cursor-pointer bg-paper px-1.5 text-sm file:mr-2.5 file:h-full file:cursor-pointer file:rounded-md file:bg-selected file:px-2 file:text-primary";

export function ClaimUpdateForm({ action }: { action: string }) {
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const resetPending = (event: PageTransitionEvent) => {
      if (event.persisted) setPending(false);
    };
    window.addEventListener("pageshow", resetPending);
    return () => window.removeEventListener("pageshow", resetPending);
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    if (pending) {
      event.preventDefault();
      return;
    }
    const form = new FormData(event.currentTarget);
    const photo = form.get("photo");
    const estimate = form.get("estimate");
    const note = String(form.get("note") ?? "").trim();
    const photoAttached = photo instanceof File && photo.name !== "";
    const estimateAttached = estimate instanceof File && estimate.name !== "";
    let message = "";
    if (photoAttached && photo.size > FILE_LIMIT) message = "Choose a photo of 5 MB or less.";
    else if (estimateAttached && estimate.size > FILE_LIMIT) message = "Choose an estimate of 5 MB or less.";
    else if (!photoAttached && !estimateAttached && !note) message = "Add a photo, an estimate or a message before sending.";
    setProblem(message);
    if (message) event.preventDefault();
    else setPending(true);
  }

  return (
    <form action={action} method="post" encType="multipart/form-data" onSubmit={submit} className="mt-5 space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0">
          <label htmlFor="update-photo" className="mb-1.5 block text-sm font-semibold">Photo</label>
          <Input
            id="update-photo"
            type="file"
            name="photo"
            accept="image/jpeg,image/png"
            aria-describedby="update-photo-hint"
            className={FILE_INPUT_CLASS}
          />
          <p id="update-photo-hint" className="mt-1.5 text-sm text-soft">JPG or PNG, up to 5 MB.</p>
        </div>
        <div className="min-w-0">
          <label htmlFor="update-estimate" className="mb-1.5 block text-sm font-semibold">Repair estimate</label>
          <Input
            id="update-estimate"
            type="file"
            name="estimate"
            accept="application/pdf,text/plain"
            aria-describedby="update-estimate-hint"
            className={FILE_INPUT_CLASS}
          />
          <p id="update-estimate-hint" className="mt-1.5 text-sm text-soft">PDF or text, up to 5 MB.</p>
        </div>
      </div>
      <div>
        <label htmlFor="update-note" className="mb-1.5 block text-sm font-semibold">Message to the reviewer</label>
        <Textarea id="update-note" name="note" maxLength={500} rows={3} aria-describedby="update-note-hint" className="min-h-24 bg-paper" />
        <p id="update-note-hint" className="mt-1.5 text-sm text-soft">Up to 500 characters.</p>
      </div>
      {problem && <p role="alert" className="rounded-md bg-flag-bg px-3 py-2.5 text-sm text-flag">{problem}</p>}
      <Button type="submit" disabled={pending} aria-busy={pending} className="h-11 w-full px-5 sm:w-auto">
        {pending ? "Sending update…" : "Send update"}
      </Button>
    </form>
  );
}
