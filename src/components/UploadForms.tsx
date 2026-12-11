"use client";

import { useActionState, useRef } from "react";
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

export function ImportForm() {
  const [state, action, pending] = useActionState(importCsv, undefined);
  return (
    <form action={action} className="card space-y-4 p-5">
      <div>
        <label className="label" htmlFor="csv_file">
          CSV file
        </label>
        <input id="csv_file" name="csv_file" type="file" accept=".csv,text/csv" className={fileInput} />
      </div>
      <div className="flex items-center gap-3 text-xs text-ink-2">
        <span className="h-px flex-1 bg-grid" /> or paste it <span className="h-px flex-1 bg-grid" />
      </div>
      <div>
        <label className="label" htmlFor="csv_text">
          CSV text
        </label>
        <textarea
          id="csv_text"
          name="csv_text"
          rows={8}
          className="field font-mono text-xs"
          placeholder={"Company,Position,Status,Next step,Applied on,Term,Location,Notes\nGoogle,Software Engineering Intern,Team matching,,2026-09-21,Summer 2027,Waterloo,"}
        />
      </div>
      <Feedback state={state} />
      <div className="flex justify-end">
        <button className="btn-primary" disabled={pending}>
          {pending ? "Importing…" : "Import"}
        </button>
      </div>
    </form>
  );
}
