"use client";

import { useActionState, useRef, useState } from "react";
import { importCsv, uploadCv, type FormState } from "@/app/actions";
import { CV_ACCEPT } from "@/lib/constants";

function Feedback({ state }: { state: FormState }) {
  if (state?.error)
    return (
      <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">
        {state.error}
      </p>
    );
  if (state?.message)
    return (
      <p role="status" className="rounded-md border border-good/30 bg-good/10 px-3 py-2 text-sm text-good-ink">
        {state.message}
      </p>
    );
  return null;
}

const fileInput =
  "field file:mr-3 file:rounded file:border-0 file:bg-surface-2 file:px-2 file:py-1 file:text-sm file:font-medium";

export function CvUploadForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await uploadCv(prev, fd);
    if (result?.message) formRef.current?.reset();
    return result;
  }, undefined);

  return (
    <form ref={formRef} action={action} className="card space-y-4 p-5">
      <h2 className="text-sm font-medium">Upload a CV</h2>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label className="label" htmlFor="cv_file">
            File (PDF, DOC, DOCX, max 10 MB)
          </label>
          <input id="cv_file" name="cv_file" type="file" accept={CV_ACCEPT} required className={fileInput} />
        </div>
        <div>
          <label className="label" htmlFor="cv_label">
            Name this version
          </label>
          <input id="cv_label" name="cv_label" placeholder="Company – date – Position (defaults to file name)" className="field" />
        </div>
        <button className="btn-primary" disabled={pending}>
          {pending ? "Uploading…" : "Upload"}
        </button>
      </div>
      <Feedback state={state} />
    </form>
  );
}

/** "Import CSV" button: pick a .csv file and it imports right away. */
export function ImportCsvButton({ className = "btn-ghost", folderId }: { className?: string; folderId?: number }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await importCsv(prev, fd);
    formRef.current?.reset();
    return result;
  }, undefined);
  const [dismissed, setDismissed] = useState<FormState>(undefined);

  return (
    <form ref={formRef} action={action}>
      {folderId && <input type="hidden" name="folder_id" value={folderId} />}
      <label
        className={`${className} cursor-pointer whitespace-nowrap ${pending ? "pointer-events-none opacity-50" : ""}`}
        title="Columns: Company (required), Position, Status, Next step, Applied on, Term, Location, Notes, Link"
      >
        <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
          <path
            d="M8 10V2.5M5 5.5l3-3 3 3M3 10.5v1A1.5 1.5 0 0 0 4.5 13h7a1.5 1.5 0 0 0 1.5-1.5v-1"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {pending ? "Importing…" : "Import CSV"}
        <input
          name="csv_file"
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          disabled={pending}
          onChange={(e) => e.currentTarget.files?.length && formRef.current?.requestSubmit()}
        />
      </label>
      {state && state !== dismissed && (
        <div className="fixed right-4 bottom-4 z-30 flex max-w-sm items-start gap-2 rounded-lg bg-surface shadow-lg">
          <div className="flex-1">
            <Feedback state={state} />
          </div>
          <button
            type="button"
            onClick={() => setDismissed(state)}
            aria-label="Dismiss"
            className="mt-1.5 mr-1.5 grid size-6 place-items-center rounded text-ink-2 hover:bg-surface-2 hover:text-ink"
          >
            ×
          </button>
        </div>
      )}
    </form>
  );
}
