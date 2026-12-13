"use client";

import Link from "next/link";
import { useActionState, useRef, useState, useTransition } from "react";
import { lookupPosting, saveApplication } from "@/app/actions";
import { CLOSED_STATUSES, CV_ACCEPT, REACHED_STAGES, STATUSES, cvVersionName, type Status } from "@/lib/constants";
import type { Application, CvWithUsage, Folder } from "@/lib/db";

type Props = {
  application?: Application;
  cvs: CvWithUsage[];
  folders: Folder[];
  folderId?: number;
};

export function ApplicationForm({ application: a, cvs, folders, folderId }: Props) {
  const [state, formAction, pending] = useActionState(saveApplication, undefined);
  const [cvChoice, setCvChoice] = useState(a ? (a.cv_id ? String(a.cv_id) : "none") : "upload");
  const today = new Date().toISOString().slice(0, 10);
  const [status, setStatus] = useState<Status>(a?.status ?? "Applied");
  const [cvLabel, setCvLabel] = useState("");
  const [cvLabelEdited, setCvLabelEdited] = useState(false);
  const syncCvLabel = (form: HTMLFormElement) => {
    if (cvLabelEdited) return;
    const v = (name: string) => (form.elements.namedItem(name) as HTMLInputElement | null)?.value ?? "";
    setCvLabel(cvVersionName(v("company"), v("applied_on") || today, v("position")));
  };

  const [lookingUp, startLookup] = useTransition();
  const [lookupNote, setLookupNote] = useState("");
  const lastLookup = useRef(a?.job_url ?? "");
  const lookUp = (input: HTMLInputElement) => {
    const form = input.form;
    const url = input.value.trim();
    const field = (name: string) => form?.elements.namedItem(name) as HTMLInputElement | null;
    if (!form || !url || url === lastLookup.current || field("company")?.value.trim()) return;
    if (!/^https?:\/\/\S+\.\S+/i.test(url)) return;
    lastLookup.current = url;
    startLookup(async () => {
      let res: Awaited<ReturnType<typeof lookupPosting>> = {};
      try {
        res = await lookupPosting(url);
      } catch {}
      const filled: string[] = [];
      for (const key of ["company", "position", "term", "location"] as const) {
        const el = field(key);
        if (res[key] && el && !el.value.trim()) {
          el.value = res[key];
          filled.push(key);
        }
      }
      if (filled.length) syncCvLabel(form);
      setLookupNote(filled.length ? `Filled ${filled.join(", ")} from the posting.` : "");
    });
  };

  return (
    <form
      action={formAction}
      onInput={(e) => syncCvLabel(e.currentTarget)}
      className="card space-y-6 p-6"
    >
      {a && <input type="hidden" name="id" value={a.id} />}

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="job_url">
            Job posting link
          </label>
          <input
            id="job_url"
            name="job_url"
            type="url"
            placeholder="https://careers.example.com/jobs/123"
            defaultValue={a?.job_url ?? ""}
            className="field"
            autoFocus={!a}
            onBlur={(e) => lookUp(e.currentTarget)}
            onPaste={(e) => {
              const input = e.currentTarget;
              setTimeout(() => lookUp(input));
            }}
          />
          {(lookingUp || lookupNote) && (
            <p className="mt-1.5 text-xs text-ink-2" aria-live="polite">
              {lookingUp ? "Looking up the posting…" : lookupNote}
            </p>
          )}
        </div>
        <div>
          <label className="label" htmlFor="company">
            Company *
          </label>
          <input id="company" name="company" required defaultValue={a?.company} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="position">
            Position
          </label>
          <input id="position" name="position" defaultValue={a?.position} className="field" />
        </div>
        <div>
          <label className="label" htmlFor="status">
            Status
          </label>
          <select
            id="status"
            name="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as Status)}
            className="field"
          >
            {STATUSES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {/* Hidden rather than removed for other statuses, so a saved value isn't lost. */}
        <div className={CLOSED_STATUSES.includes(status) ? "" : "hidden"}>
          <label className="label" htmlFor="reached">
            {status === "Rejected" ? "Rejected after" : "Got as far as"}
          </label>
          <select id="reached" name="reached" defaultValue={a?.reached ?? ""} className="field">
            <option value="">Just applying (no OA or interviews)</option>
            {REACHED_STAGES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="applied_on">
            Applied on
          </label>
          <input
            id="applied_on"
            name="applied_on"
            type="date"
            defaultValue={a ? (a.applied_on ?? "") : today}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="term">
            Term
          </label>
          <input id="term" name="term" placeholder="Summer 2027" defaultValue={a?.term ?? ""} className="field" list="terms" />
          <datalist id="terms">
            {["Summer 2027", "Fall 2027", "Winter 2027", "Winter 2028", "Full-time"].map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="label" htmlFor="location">
            Location
          </label>
          <input id="location" name="location" placeholder="Toronto" defaultValue={a?.location ?? ""} className="field" />
        </div>
        {folders.length > 0 && (
          <div>
            <label className="label" htmlFor="folder_id">
              Folder
            </label>
            <select id="folder_id" name="folder_id" defaultValue={a ? (a.folder_id ?? "") : (folderId ?? "")} className="field">
              <option value="">No folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-lg bg-surface-2 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-medium">CV you applied with</h2>
          <Link href="/cvs" className="text-xs text-ink-2 hover:text-ink">
            Manage CVs
          </Link>
        </div>
        <select
          name="cv_choice"
          value={cvChoice}
          onChange={(e) => {
            setCvChoice(e.target.value);
            if (e.target.form) syncCvLabel(e.target.form);
          }}
          className="field"
          aria-label="CV"
        >
          {cvs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label} ({c.original_name})
            </option>
          ))}
          <option value="upload">Upload a new CV…</option>
          <option value="none">No CV</option>
        </select>
        {cvChoice === "upload" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="cv_file">
                File (PDF, DOC, DOCX, max 10 MB)
              </label>
              <input id="cv_file" name="cv_file" type="file" accept={CV_ACCEPT} required className="field file:mr-3 file:border-0 file:bg-transparent file:text-sm file:font-medium" />
            </div>
            <div>
              <label className="label" htmlFor="cv_label">
                Name this version
              </label>
              <input
                id="cv_label"
                name="cv_label"
                value={cvLabel}
                onChange={(e) => {
                  setCvLabel(e.target.value);
                  setCvLabelEdited(e.target.value !== "");
                }}
                placeholder="Company – date – Position"
                className="field"
              />
            </div>
          </div>
        )}
      </section>

      <section className="grid gap-4">
        <div>
          <label className="label" htmlFor="next_step">
            Next step
          </label>
          <input
            id="next_step"
            name="next_step"
            placeholder="e.g. Complete OA by Friday"
            defaultValue={a?.next_step ?? ""}
            className="field"
          />
        </div>
        <div>
          <label className="label" htmlFor="notes">
            Notes
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={4}
            placeholder="Referral, recruiter name, how the interview went…"
            defaultValue={a?.notes ?? ""}
            className="field resize-y"
          />
        </div>
      </section>

      {state?.error && (
        <p role="alert" className="rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-end gap-2">
        <Link href={a ? `/applications/${a.id}` : folderId ? `/?folder=${folderId}` : "/"} className="btn-ghost">
          Cancel
        </Link>
        <button type="submit" disabled={pending} className="btn-primary">
          {pending ? "Saving…" : a ? "Save changes" : "Add application"}
        </button>
      </div>
    </form>
  );
}
