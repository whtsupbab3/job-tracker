import Form from "next/form";
import Link from "next/link";
import { ACTIVE_STATUSES, CLOSED_STATUSES, STATUSES, isStatus, reachedShort } from "@/lib/constants";
import { listApplications, type Application } from "@/lib/db";
import { StatusSelect } from "@/components/StatusSelect";
import { ImportCsvButton } from "@/components/UploadForms";

type Search = { q?: string; status?: string; sort?: string; dir?: string };
type SortKey = "applied_on" | "company" | "status" | "term";

const SORTS: Record<SortKey, (a: Application, b: Application) => number> = {
  applied_on: (a, b) => (a.applied_on ?? "").localeCompare(b.applied_on ?? ""),
  company: (a, b) => a.company.localeCompare(b.company, undefined, { sensitivity: "base" }),
  status: (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status),
  term: (a, b) => (a.term ?? "").localeCompare(b.term ?? ""),
};

function hrefWith(current: Search, patch: Partial<Search>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...current, ...patch })) if (v) params.set(k, v);
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

function daysAgo(date: string | null) {
  if (!date) return null;
  const days = Math.floor((Date.now() - Date.parse(`${date}T12:00:00Z`)) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "1 day ago";
  if (days < 60) return `${days} days ago`;
  return `${Math.round(days / 30)} months ago`;
}

function SortHeader({
  k,
  sp,
  sortKey,
  dir,
  children,
}: {
  k: SortKey;
  sp: Search;
  sortKey: SortKey;
  dir: number;
  children: React.ReactNode;
}) {
  const active = sortKey === k;
  const nextDir = active ? (dir === 1 ? "desc" : "asc") : k === "applied_on" ? "desc" : "asc";
  return (
    <Link href={hrefWith(sp, { sort: k, dir: nextDir })} className="inline-flex items-center gap-1 hover:text-ink">
      {children}
      <span className={active ? "text-ink" : "text-transparent"} aria-hidden>
        {dir === 1 ? "↑" : "↓"}
      </span>
    </Link>
  );
}

export default async function ApplicationsPage({ searchParams }: PageProps<"/">) {
  const sp = (await searchParams) as Search;
  const all = await listApplications();

  const q = sp.q?.trim().toLowerCase() ?? "";
  const statusFilter = sp.status ?? "";
  const sortKey: SortKey = sp.sort && sp.sort in SORTS ? (sp.sort as SortKey) : "applied_on";
  const dir = sp.dir === "asc" ? 1 : sp.dir === "desc" ? -1 : sortKey === "applied_on" ? -1 : 1;

  const rows = all
    .filter((a) => {
      if (statusFilter === "active") return ACTIVE_STATUSES.includes(a.status);
      if (isStatus(statusFilter)) return a.status === statusFilter;
      return true;
    })
    .filter((a) =>
      !q
        ? true
        : [a.company, a.position, a.location, a.term, a.notes, a.next_step]
            .filter(Boolean)
            .some((v) => v!.toLowerCase().includes(q)),
    )
    .sort((a, b) => SORTS[sortKey](a, b) * dir || b.id - a.id);

  const counts = {
    all: all.length,
    active: all.filter((a) => ACTIVE_STATUSES.includes(a.status)).length,
    ...Object.fromEntries(STATUSES.map((s) => [s, all.filter((a) => a.status === s).length])),
  } as Record<string, number>;

  const chips = [
    { key: "", label: "All", n: counts.all },
    { key: "active", label: "Active", n: counts.active },
    ...STATUSES.filter((s) => counts[s] > 0).map((s) => ({ key: s, label: s, n: counts[s] })),
  ];

  const nextSteps = all.filter((a) => a.next_step && ACTIVE_STATUSES.concat("Wishlist").includes(a.status));

  if (all.length === 0) {
    return (
      <div className="card mx-auto max-w-xl p-10 text-center">
        <h1 className="text-xl font-semibold">No applications yet</h1>
        <p className="mt-2 text-sm text-ink-2">
          Add your first one with the job link and the CV you sent, or import your existing spreadsheet.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/applications/new" className="btn-primary">
            Add application
          </Link>
          <ImportCsvButton />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Applications</h1>
          <p className="mt-1 text-sm text-ink-2">
            {counts.all} total · {counts.active} active · {counts.Rejected} rejected
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <Form action="/" className="flex min-w-0 flex-1 gap-2">
            {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
            <input
              name="q"
              defaultValue={sp.q}
              placeholder="Search company, role, notes…"
              className="field sm:w-72"
              aria-label="Search applications"
            />
            <button className="btn-ghost">Search</button>
          </Form>
          <ImportCsvButton />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {chips.map((c) => {
          const active = statusFilter === c.key;
          return (
            <Link
              key={c.key || "all"}
              href={hrefWith(sp, { status: c.key || undefined })}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink-2 hover:text-ink"
              }`}
            >
              {c.label} <span className="tabular-nums opacity-70">{c.n}</span>
            </Link>
          );
        })}
      </div>

      {nextSteps.length > 0 && !q && !statusFilter && (
        <section className="card p-4">
          <h2 className="mb-3 text-sm font-medium">Next steps</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {nextSteps.map((a) => (
              <li key={a.id}>
                <Link href={`/applications/${a.id}`} className="block rounded-lg bg-surface-2 px-3 py-2 hover:bg-grid">
                  <span className="text-sm font-medium">{a.company}</span>
                  <span className="mt-0.5 block text-xs text-ink-2">{a.next_step}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="card overflow-hidden">
        <table className="w-full table-fixed text-sm">
          <thead className="border-b border-line bg-surface-2/50 text-left text-xs text-ink-2">
            <tr>
              <th className="w-[40%] px-4 py-3 font-medium sm:w-[34%]">
                <SortHeader sp={sp} sortKey={sortKey} dir={dir} k="company">Company</SortHeader>
              </th>
              <th className="w-40 px-4 py-3 font-medium">
                <SortHeader sp={sp} sortKey={sortKey} dir={dir} k="status">Status</SortHeader>
              </th>
              <th className="hidden w-32 px-4 py-3 font-medium sm:table-cell">
                <SortHeader sp={sp} sortKey={sortKey} dir={dir} k="applied_on">Applied</SortHeader>
              </th>
              <th className="hidden px-4 py-3 font-medium lg:table-cell">
                <SortHeader sp={sp} sortKey={sortKey} dir={dir} k="term">Term</SortHeader>
              </th>
              <th className="hidden px-4 py-3 font-medium md:table-cell">Location</th>
              <th className="hidden px-4 py-3 font-medium xl:table-cell">CV</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((a) => (
              // The company link stretches over the whole row; controls inside sit above it (relative z-10).
              <tr key={a.id} className="relative align-top transition-colors hover:bg-surface-2/60">
                <td className="px-4 py-3">
                  <Link
                    href={`/applications/${a.id}`}
                    className="font-medium after:absolute after:inset-0 after:content-['']"
                  >
                    {a.company}
                  </Link>
                  <span className="mt-0.5 block truncate text-ink-2" title={a.position || undefined}>
                    {a.position || "—"}
                    {a.job_url && (
                      <a
                        href={a.job_url}
                        target="_blank"
                        rel="noreferrer"
                        className="relative z-10 ml-1.5 text-link hover:underline"
                        title="Open job posting"
                      >
                        ↗
                      </a>
                    )}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="relative z-10 inline-block">
                    <StatusSelect id={a.id} status={a.status} />
                  </span>
                  {CLOSED_STATUSES.includes(a.status) && a.reached && (
                    <span className="mt-1 block pl-2 text-xs text-ink-2">{reachedShort(a.reached)}</span>
                  )}
                </td>
                <td className="hidden px-4 py-3 whitespace-nowrap sm:table-cell">
                  {a.applied_on ? (
                    <>
                      <span className="tabular-nums">{a.applied_on}</span>
                      <span className="block text-xs text-ink-2">{daysAgo(a.applied_on)}</span>
                    </>
                  ) : (
                    <span className="text-ink-2">—</span>
                  )}
                </td>
                <td className="hidden truncate px-4 py-3 lg:table-cell">{a.term ?? <span className="text-ink-2">—</span>}</td>
                <td className="hidden truncate px-4 py-3 md:table-cell">{a.location ?? <span className="text-ink-2">—</span>}</td>
                <td className="hidden px-4 py-3 xl:table-cell">
                  {a.cv_id ? (
                    <a
                      href={`/api/cvs/${a.cv_id}`}
                      target="_blank"
                      rel="noreferrer"
                      title={a.cv_label ?? undefined}
                      className="relative z-10 block truncate text-link hover:underline"
                    >
                      {a.cv_label}
                    </a>
                  ) : (
                    <span className="text-ink-2">—</span>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-2">
                  Nothing matches these filters.{" "}
                  <Link href="/" className="text-link hover:underline">
                    Clear filters
                  </Link>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
