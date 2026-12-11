// Dependency-free server-rendered charts: thin bars, one hue per series,
// hairline grid, hover tooltips, table view.

type Row = { label: string; value: number; sub?: string; tooltip?: string };

function Tooltip({ children }: { children: React.ReactNode }) {
  return (
    <span
      role="tooltip"
      className="pointer-events-none invisible absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap text-ink shadow-lg group-hover:visible group-focus-visible:visible"
    >
      {children}
    </span>
  );
}

export function ChartCard({
  title,
  subtitle,
  table,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  table?: { head: string[]; rows: (string | number)[][] };
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`card flex flex-col p-5 ${className}`}>
      <h2 className="text-sm font-medium">{title}</h2>
      {subtitle && <p className="mt-0.5 text-xs text-ink-2">{subtitle}</p>}
      <div className="mt-5 flex-1">{children}</div>
      {table && (
        <details className="mt-4 text-xs text-ink-2">
          <summary className="cursor-pointer select-none hover:text-ink">Show as table</summary>
          <table className="mt-2 w-full">
            <thead>
              <tr className="border-b border-grid text-left">
                {table.head.map((h, i) => (
                  <th key={h} className={`py-1 font-medium ${i > 0 ? "text-right" : ""}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums text-ink">
              {table.rows.map((r, i) => (
                <tr key={i} className="border-b border-grid/60">
                  {r.map((c, j) => (
                    <td key={j} className={`py-1 ${j > 0 ? "text-right" : ""}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

export function StatTile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-ink-2">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-1 text-xs text-ink-2">{sub}</p>}
    </div>
  );
}

/** Horizontal bars; `colors` overrides per-bar fill (e.g. funnel ramp). */
export function BarList({
  rows,
  max,
  format = (v) => String(v),
  colors,
}: {
  rows: Row[];
  max?: number;
  format?: (v: number) => string;
  colors?: string[];
}) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-2.5">
      {rows.map((r, i) => {
        const pct = (r.value / top) * 100;
        return (
          <li key={r.label} className="grid grid-cols-[minmax(6rem,9rem)_1fr] items-center gap-3">
            <div className="min-w-0 text-xs">
              <p className="truncate text-ink" title={r.label}>
                {r.label}
              </p>
              {r.sub && <p className="truncate text-ink-2">{r.sub}</p>}
            </div>
            <div
              tabIndex={0}
              className="group relative flex h-6 items-center gap-2 border-l border-baseline outline-none"
              aria-label={`${r.label}: ${r.tooltip ?? format(r.value)}`}
            >
              {r.value > 0 && (
                <span
                  className="h-5 rounded-r-[4px] transition-opacity group-hover:opacity-80"
                  style={{ width: `max(${pct}%, 3px)`, background: colors?.[i] ?? "var(--series-1)" }}
                />
              )}
              <span className="text-xs font-medium tabular-nums">{format(r.value)}</span>
              <Tooltip>
                <span className="font-medium">{r.label}</span> · {r.tooltip ?? format(r.value)}
              </Tooltip>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function niceTicks(max: number): number[] {
  if (max <= 4) return Array.from({ length: Math.max(max, 1) + 1 }, (_, i) => i);
  const step = max <= 10 ? 2 : max <= 20 ? 5 : Math.ceil(max / 4 / 5) * 5;
  const ticks: number[] = [];
  for (let t = 0; t <= max + step - 1; t += step) ticks.push(t);
  return ticks;
}

/** Columns over time; labels only the peak. */
export function ColumnChart({ data, unit = "applications" }: { data: { label: string; value: number }[]; unit?: string }) {
  const peak = Math.max(0, ...data.map((d) => d.value));
  const ticks = niceTicks(peak);
  const top = ticks[ticks.length - 1] || 1;
  const peakIndex = data.findLastIndex((d) => d.value === peak && peak > 0);
  const H = 180;

  return (
    <div className="flex gap-2">
      <div className="relative w-6 shrink-0 text-right text-[11px] tabular-nums text-ink-2" style={{ height: H }}>
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / top) * H }}>
            {t}
          </span>
        ))}
      </div>
      <div className="min-w-0 flex-1">
        <div className="relative" style={{ height: H }}>
          {ticks.map((t) => (
            <div
              key={t}
              className={`absolute inset-x-0 border-t ${t === 0 ? "border-baseline" : "border-grid"}`}
              style={{ top: H - (t / top) * H }}
            />
          ))}
          <div className="absolute inset-0 flex items-end gap-0.5">
            {data.map((d, i) => (
              <div
                key={d.label}
                tabIndex={0}
                className="group relative flex h-full flex-1 items-end justify-center outline-none"
                aria-label={`Week of ${d.label}: ${d.value} ${unit}`}
              >
                <span className="absolute inset-0 rounded-sm group-hover:bg-surface-2/70" />
                {d.value > 0 && (
                  <span
                    className="relative w-full max-w-6 rounded-t-[4px]"
                    style={{ height: (d.value / top) * H, background: "var(--series-1)" }}
                  />
                )}
                {i === peakIndex && (
                  <span
                    className="absolute text-[11px] font-medium tabular-nums"
                    style={{ bottom: (d.value / top) * H + 4 }}
                  >
                    {d.value}
                  </span>
                )}
                <Tooltip>
                  Week of {d.label} · <span className="font-medium">{d.value}</span> {unit}
                </Tooltip>
              </div>
            ))}
          </div>
        </div>
        <div className="mt-1.5 flex gap-0.5 text-[11px] text-ink-2">
          {data.map((d, i) => (
            <span key={d.label} className="flex-1 truncate text-center">
              {i % 2 === data.length % 2 ? d.label : ""}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Thin segmented bar with legend. */
export function SegmentedBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const visible = parts.filter((p) => p.value > 0);
  return (
    <div>
      <div className="flex h-2 gap-[2px] overflow-hidden rounded-full" role="img" aria-label={visible.map((p) => `${p.label} ${p.value}`).join(", ")}>
        {visible.map((p) => (
          <span key={p.label} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        {visible.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: p.color }} aria-hidden />
            {p.label} <span className="font-medium tabular-nums text-ink">{p.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
