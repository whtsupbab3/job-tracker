import Link from "next/link";
import { BarList, ChartCard, ColumnChart, SegmentedBar, StatTile } from "@/components/charts";
import { FlowChart } from "@/components/FlowChart";
import { listApplications, listEvents, listFolders } from "@/lib/db";
import { computeStats } from "@/lib/stats";

const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);

export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  const { folder: folderParam } = await searchParams;
  const [everything, allEvents, folders] = await Promise.all([listApplications(), listEvents(), listFolders()]);
  const folder = folders.find((f) => String(f.id) === folderParam);
  const apps = folder ? everything.filter((a) => a.folder_id === folder.id) : everything;
  const ids = new Set(apps.map((a) => a.id));
  const events = folder ? allEvents.filter((e) => ids.has(e.application_id)) : allEvents;

  const folderPicker = folders.length > 0 && (
    <nav aria-label="Folder" className="flex flex-wrap gap-1.5">
      {[{ id: undefined, name: "All folders" }, ...folders].map((f) => {
        const active = f.id === folder?.id;
        return (
          <Link
            key={f.id ?? "all"}
            href={f.id ? `/stats?folder=${f.id}` : "/stats"}
            aria-current={active ? "page" : undefined}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              active ? "border-ink bg-ink text-surface" : "border-line bg-surface text-ink-2 hover:text-ink"
            }`}
          >
            {f.name}
          </Link>
        );
      })}
    </nav>
  );

  if (apps.length === 0 && folder) {
    return (
      <div className="space-y-6">
        <h1 className="page-title">Statistics</h1>
        {folderPicker}
        <p className="text-sm text-ink-2">No applications in {folder.name} yet.</p>
      </div>
    );
  }

  if (apps.length === 0) {
    return (
      <div className="max-w-2xl py-10">
        <h1 className="page-title">No statistics yet.</h1>
        <p className="mt-4 text-lg text-ink-2">Add or import applications and your numbers will show up here.</p>
        <Link href="/applications/new" className="btn-primary mt-8">
          Add application
        </Link>
      </div>
    );
  }

  const s = computeStats(apps, events);
  const closedOther = apps.filter((a) => a.status === "Withdrawn" || a.status === "Ghosted").length;
  const offers = apps.filter((a) => a.status === "Offer" || a.status === "Accepted").length;
  const activeNoOffer = s.active - apps.filter((a) => a.status === "Offer").length;
  const weeksWithData = s.perWeek.reduce((sum, w) => sum + w.value, 0);
  const label = (id: string) => s.flow.nodes.find((n) => n.id === id)?.label ?? id;
  const flowRows = s.flow.links
    .filter((l) => !l.source.startsWith("via-"))
    .map((l) => {
      const to = l.target.startsWith("via-") ? s.flow.links.find((x) => x.source === l.target)!.target : l.target;
      return [`${label(l.source)} → ${label(to)}`, l.value, pct(l.value / s.submitted)];
    });

  return (
    <div className="space-y-8">
      <h1 className="page-title sm:text-6xl">{folder ? folder.name : "Statistics"}</h1>

      {folderPicker}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Applications sent" value={String(s.submitted)} />
        <StatTile label="Active" value={String(s.active)} sub="waiting on a reply or in process" />
        <StatTile label="Response rate" value={pct(s.responseRate)} sub={`${s.responded} heard back`} />
        <StatTile label="Interview rate" value={pct(s.interviewRate)} sub={`${s.reachedInterview} reached interviews`} />
        <StatTile label="Offers" value={String(s.offers)} />
      </div>

      {s.submitted > 0 && (
        <ChartCard title="Where things stand" subtitle="Every sent application by its current outcome">
          <SegmentedBar
            parts={[
              { label: "In progress", value: activeNoOffer, color: "var(--waiting)" },
              { label: "Offer", value: offers, color: "var(--accent)" },
              { label: "Rejected", value: s.rejected, color: "var(--bad)" },
              { label: "Ghosted / withdrawn", value: closedOther, color: "var(--closed)" },
            ]}
          />
        </ChartCard>
      )}

      {s.submitted > 0 && (
        <ChartCard
          title="Pipeline"
          subtitle={`Where your ${s.submitted} sent application${s.submitted === 1 ? "" : "s"} went, by the furthest stage each one reached.`}
          table={{ head: ["Step", "Applications", "% of sent"], rows: flowRows }}
        >
          <FlowChart flow={s.flow} />
        </ChartCard>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Applications per week"
          subtitle={
            weeksWithData === s.submitted
              ? "Last 12 weeks, by applied-on date"
              : `Last 12 weeks, by applied-on date (${s.submitted - weeksWithData} older or undated not shown)`
          }
          table={{ head: ["Week of", "Applications"], rows: s.perWeek.map((w) => [w.label, w.value]) }}
        >
          <ColumnChart data={s.perWeek} />
        </ChartCard>

        <ChartCard
          title="By current status"
          table={{ head: ["Status", "Applications"], rows: s.byStatus.map((c) => [c.label, c.value]) }}
        >
          <BarList rows={s.byStatus} />
        </ChartCard>

        <ChartCard
          title="By location"
          table={{ head: ["Location", "Applications"], rows: s.byLocation.map((c) => [c.label, c.value]) }}
        >
          <BarList rows={s.byLocation} />
        </ChartCard>
      </div>
    </div>
  );
}
