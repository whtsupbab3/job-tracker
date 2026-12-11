import Link from "next/link";
import { BarList, ChartCard, ColumnChart, SegmentedBar, StatTile } from "@/components/charts";
import { listApplications, listCvs, listEvents } from "@/lib/db";
import { computeStats } from "@/lib/stats";

const pct = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);
const FUNNEL_COLORS = ["var(--ord-1)", "var(--ord-2)", "var(--ord-3)", "var(--ord-4)", "var(--ord-5)"];

export default async function StatsPage() {
  const [apps, events, cvs] = await Promise.all([listApplications(), listEvents(), listCvs()]);

  if (apps.length === 0) {
    return (
      <div className="card mx-auto max-w-xl p-10 text-center">
        <h1 className="text-xl font-semibold">No statistics yet</h1>
        <p className="mt-2 text-sm text-ink-2">Add or import applications and your numbers will show up here.</p>
        <Link href="/applications/new" className="btn-primary mt-6">
          Add application
        </Link>
      </div>
    );
  }

  const s = computeStats(apps, events, cvs);
  const closedOther = apps.filter((a) => a.status === "Withdrawn" || a.status === "Ghosted").length;
  const offers = apps.filter((a) => a.status === "Offer" || a.status === "Accepted").length;
  const activeNoOffer = s.active - apps.filter((a) => a.status === "Offer").length;
  const weeksWithData = s.perWeek.reduce((sum, w) => sum + w.value, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Statistics</h1>
        <p className="mt-1 text-sm text-ink-2">
          {s.submitted} applications sent{s.wishlist ? `, ${s.wishlist} on the wishlist` : ""}.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Applications sent" value={String(s.submitted)} />
        <StatTile label="Active" value={String(s.active)} sub="waiting on a reply or in process" />
        <StatTile label="Response rate" value={pct(s.responseRate)} sub={`${s.responded} heard back`} />
        <StatTile label="Interview rate" value={pct(s.interviewRate)} sub={`${s.reachedInterview} reached interviews`} />
        <StatTile label="Offers" value={String(s.offers)} />
      </div>

      <ChartCard title="Where things stand" subtitle="Every application by its current outcome">
        <SegmentedBar
          parts={[
            { label: "In progress", value: activeNoOffer, color: "var(--accent)" },
            { label: "Offer", value: offers, color: "var(--good)" },
            { label: "Rejected", value: s.rejected, color: "var(--bad)" },
            { label: "Ghosted / withdrawn", value: closedOther, color: "var(--baseline)" },
            { label: "Wishlist", value: s.wishlist, color: "var(--grid)" },
          ]}
        />
      </ChartCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard
          title="Pipeline"
          subtitle="How many applications reached each stage (furthest stage ever reached)"
          table={{
            head: ["Stage", "Applications", "% of sent"],
            rows: s.funnel.map((f) => [f.label, f.value, pct(s.submitted ? f.value / s.submitted : null)]),
          }}
        >
          <BarList
            colors={FUNNEL_COLORS}
            max={s.submitted}
            rows={s.funnel.map((f) => ({
              label: f.label,
              value: f.value,
              sub: `${pct(s.submitted ? f.value / s.submitted : null)} of sent`,
            }))}
          />
        </ChartCard>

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
          title="Response rate by CV"
          subtitle="Share of applications sent with each CV that got any reply (including rejections)"
          table={{
            head: ["CV", "Sent", "Heard back", "Rate"],
            rows: s.byCv.map((c) => [c.label, c.used, c.responded, pct(c.rate)]),
          }}
        >
          {s.byCv.length ? (
            <BarList
              max={1}
              format={(v) => pct(v)}
              rows={s.byCv.map((c) => ({
                label: c.label,
                value: c.rate ?? 0,
                sub: `${c.used} sent`,
                tooltip: `${c.responded} of ${c.used} heard back (${pct(c.rate)})`,
              }))}
            />
          ) : (
            <p className="text-sm text-ink-2">
              Attach CVs to applications to compare versions. <Link href="/cvs" className="text-accent hover:underline">Upload a CV</Link>
            </p>
          )}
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
