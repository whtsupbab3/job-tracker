import Form from "next/form";
import Link from "next/link";
import { ACTIVE_STATUSES, CLOSED_STATUSES, STATUSES, isStatus, reachedShort } from "@/lib/constants";
import { listApplications, listFolders, type Application } from "@/lib/db";
import { AllCheckbox, BulkBar, BulkSelectProvider, RowCheckbox } from "@/components/BulkSelect";
import { FolderMenu, NewFolderButton } from "@/components/Folders";
import { StatusSelect } from "@/components/StatusSelect";
import { ImportCsvButton } from "@/components/UploadForms";

type Search = { q?: string; status?: string; sort?: string; dir?: string; folder?: string };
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
  const [everything, folders] = await Promise.all([listApplications(), listFolders()]);

  const folder = folders.find((f) => String(f.id) === sp.folder);
  const unfiledView = sp.folder === "none";
  const all = folder
    ? everything.filter((a) => a.folder_id === folder.id)
    : unfiledView
      ? everything.filter((a) => a.folder_id === null)
      : everything;
  const unfiled = everything.filter((a) => a.folder_id === null).length;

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

  if (everything.length === 0) {
    return (
      <div className="max-w-2xl py-10">
        <h1 className="page-title">No applications yet.</h1>
        <p className="mt-4 text-lg text-ink-2">
          Add your first one with the job link and the CV you sent, or import your existing spreadsheet.
        </p>
        <div className="mt-8 flex flex-wrap gap-2">
          <Link href="/applications/new" className="btn-primary">
            Add application
          </Link>
          <ImportCsvButton />
        </div>
      </div>
    );
  }

  const keepSort = { sort: sp.sort, dir: sp.dir };
  const folderTabs = [
    { key: "", label: "All", n: everything.length },
    ...folders.map((f) => ({ key: String(f.id), label: f.name, n: f.count })),
    ...(folders.length > 0 && unfiled > 0 ? [{ key: "none", label: "No folder", n: unfiled }] : []),
  ];
  const currentTab = folder ? String(folder.id) : unfiledView ? "none" : "";
  const title = folder?.name ?? (unfiledView ? "No folder" : "Applications");

  return (
    <div className="space-y-8">
      <nav aria-label="Folders" className="-mt-2 flex items-center gap-1 overflow-x-auto shadow-[inset_0_-1px_0_var(--border)]">
        {folderTabs.map((t) => {
          const active = t.key === currentTab;
          return (
            <Link
              key={t.key || "all"}
              href={hrefWith(keepSort, { folder: t.key || undefined })}
              aria-current={active ? "page" : undefined}
              className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm whitespace-nowrap transition-colors ${
                active ? "border-accent font-medium text-ink" : "border-transparent text-ink-2 hover:text-ink"
              }`}
            >
              {t.key && t.key !== "none" && (
                <svg viewBox="0 0 16 16" className={`size-4 ${active ? "text-accent" : ""}`} aria-hidden>
                  <path
                    d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.5 1.5h4.9A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinejoin="round"
                  />
                </svg>
              )}
              {t.label}
              <span className="text-xs tabular-nums text-ink-2">{t.n}</span>
            </Link>
          );
        })}
        <div className="shrink-0 py-1 pl-1">
          <NewFolderButton />
        </div>
        <div className="ml-auto shrink-0 py-1">
          <ImportCsvButton
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
            folderId={folder?.id}
          />
        </div>
      </nav>

      <div className="grid gap-6 md:grid-cols-[1fr_17rem] md:gap-10">
        <div className="flex items-end gap-1">
          <h1 className="page-title sm:text-6xl">{title}</h1>
          {folder && (
            <div className="pb-2">
              <FolderMenu id={folder.id} name={folder.name} count={folder.count} />
            </div>
          )}
        </div>
        <p className="self-end border-l border-rule py-1 pl-4 text-[15px] leading-snug">
          {counts.all} application{counts.all === 1 ? "" : "s"}, {counts.active} still active and {counts.Rejected}{" "}
          rejected.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => {
            const active = statusFilter === c.key;
            return (
              <Link
                key={c.key || "all"}
                href={hrefWith(sp, { status: c.key || undefined })}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  active ? "border-ink bg-ink text-page" : "border-line bg-surface text-ink-2 hover:text-ink"
                }`}
              >
                {c.label} <span className="tabular-nums opacity-70">{c.n}</span>
              </Link>
            );
          })}
        </div>
        <Form action="/" className="flex w-full gap-2 sm:w-auto">
          {sp.folder && <input type="hidden" name="folder" value={sp.folder} />}
          {statusFilter && <input type="hidden" name="status" value={statusFilter} />}
          <input
            name="q"
            defaultValue={sp.q}
            placeholder="Search company, role, notes…"
            className="field rounded-full px-4 sm:w-64"
            aria-label="Search applications"
          />
          <button className="btn-ghost">Search</button>
        </Form>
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

      <BulkSelectProvider key={JSON.stringify(sp)}>
        <div className="card overflow-hidden">
          <table className="w-full table-fixed text-sm">
            <thead className="border-b border-line bg-surface-2/50 text-left text-xs text-ink-2">
              <tr>
                <th className="w-10 py-3 pr-0 pl-4">
                  <AllCheckbox ids={rows.map((a) => a.id)} />
                </th>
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
                // Row-wide link; controls inside sit above it (z-10).
                <tr key={a.id} className="relative align-top transition-colors hover:bg-surface-2/60">
                  <td className="py-3.5 pr-0 pl-4">
                    <RowCheckbox id={a.id} label={a.company} />
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/applications/${a.id}`}
                      className="font-medium after:absolute after:inset-0 after:content-['']"
                    >
                      {a.company}
                    </Link>
                    {!folder && !unfiledView && a.folder_name && (
                      <span className="ml-2 rounded bg-surface-2 px-1.5 py-0.5 align-[1px] text-[11px] text-ink-2">
                        {a.folder_name}
                      </span>
                    )}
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
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-2">
                    {all.length === 0 ? (
                      <>
                        This folder is empty. Add an application here, import a CSV, or tick applications in{" "}
                        <Link href="/" className="text-link hover:underline">
                          All
                        </Link>{" "}
                        and move them in.
                      </>
                    ) : (
                      <>
                        Nothing matches these filters.{" "}
                        <Link href={hrefWith({}, { folder: sp.folder })} className="text-link hover:underline">
                          Clear filters
                        </Link>
                      </>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <BulkBar folders={folders} currentFolder={folder?.id} />
      </BulkSelectProvider>
    </div>
  );
}
