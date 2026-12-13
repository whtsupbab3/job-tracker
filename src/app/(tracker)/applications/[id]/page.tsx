import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteApplication } from "@/app/actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { StatusBadge } from "@/components/StatusBadge";
import { StatusSelect } from "@/components/StatusSelect";
import { getApplication, listEvents } from "@/lib/db";
import { CLOSED_STATUSES, reachedShort } from "@/lib/constants";

function formatDateTime(iso: string) {
  // Date-only events have no real time.
  if (iso.endsWith("T12:00:00.000Z"))
    return new Date(iso).toLocaleDateString("en-CA", { dateStyle: "medium", timeZone: "UTC" });
  return new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
}

export default async function ApplicationPage({ params, searchParams }: PageProps<"/applications/[id]">) {
  const { id } = await params;
  const { saved } = await searchParams;
  const appId = Number(id);
  const [a, events] = await Promise.all([getApplication(appId), listEvents(appId)]);
  if (!a) notFound();

  const details: [string, React.ReactNode][] = [
    [
      "Folder",
      a.folder_id ? (
        <Link href={`/?folder=${a.folder_id}`} className="text-link hover:underline">
          {a.folder_name}
        </Link>
      ) : null,
    ],
    ["Applied on", a.applied_on],
    ["Term", a.term],
    ["Location", a.location],
    [
      "CV",
      a.cv_id ? (
        <a href={`/api/cvs/${a.cv_id}`} target="_blank" rel="noreferrer" className="text-link hover:underline">
          {a.cv_label} ↗
        </a>
      ) : null,
    ],
    [
      "Posting",
      a.job_url ? (
        <a href={a.job_url} target="_blank" rel="noreferrer" className="break-all text-link hover:underline">
          {a.job_url}
        </a>
      ) : null,
    ],
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={a.folder_id ? `/?folder=${a.folder_id}` : "/"} className="text-sm text-ink-2 hover:text-ink">
        ← {a.folder_name ?? "All applications"}
      </Link>

      {saved && (
        <p role="status" className="rounded-md border border-good/30 bg-good/10 px-3 py-2 text-sm text-good-ink">
          Saved.
        </p>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{a.company}</h1>
          <p className="mt-1 text-ink-2">{a.position || "Position not set"}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusSelect id={a.id} status={a.status} />
          {CLOSED_STATUSES.includes(a.status) && a.reached && (
            <span className="text-sm text-ink-2">{reachedShort(a.reached)}</span>
          )}
          <Link href={`/applications/${a.id}/edit`} className="btn-ghost">
            Edit
          </Link>
          <ConfirmButton
            action={deleteApplication.bind(null, a.id)}
            confirm={`Delete the ${a.company} application? This can't be undone.`}
          >
            Delete
          </ConfirmButton>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_280px]">
        <div className="space-y-6">
          {a.next_step && (
            <section className="card border-accent/40 p-5">
              <h2 className="text-xs font-medium text-ink-2">Next step</h2>
              <p className="mt-1">{a.next_step}</p>
            </section>
          )}
          <section className="card p-5">
            <h2 className="text-xs font-medium text-ink-2">Notes</h2>
            <p className="mt-1 whitespace-pre-wrap">{a.notes || <span className="text-ink-2">No notes yet.</span>}</p>
          </section>
          <section className="card p-5">
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-ink-2">{label}</dt>
                  <dd className="mt-0.5 text-sm">{value || <span className="text-ink-2">—</span>}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="card h-fit p-5">
          <h2 className="mb-4 text-xs font-medium text-ink-2">Status history</h2>
          <ol className="relative space-y-4 border-l border-grid pl-4">
            {[...events].reverse().map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-surface bg-baseline" />
                <StatusBadge status={e.status} />
                <p className="mt-1 text-xs text-ink-2">
                  {e.imported ? `Imported (applied ${a.applied_on ?? "date unknown"})` : formatDateTime(e.at)}
                </p>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  );
}
