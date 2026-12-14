"use client";

import { useMemo, useState } from "react";
import type { Flow, FlowNode, FlowTone } from "@/lib/stats";

const TONE: Record<FlowTone, string> = {
  root: "var(--ink)",
  via: "transparent",
  forward: "var(--accent)",
  waiting: "var(--waiting)",
  rejected: "var(--bad)",
  closed: "var(--closed)",
};

const W = 1040;
const PAD_Y = 18;
const GAP = 14;
const NODE_W = 6;
const LABEL_H = 40;
const LEFT = 120;
const RIGHT = 120;

type Placed = FlowNode & { x: number; y: number; h: number };

// A thin outline in the card colour keeps labels readable where they sit over a band.
const HALO = { paintOrder: "stroke", stroke: "var(--surface)", strokeWidth: 4, strokeLinejoin: "round" } as const;
type Band = { id: string; hoverId: string; source: Placed; target: Placed; value: number; d: string };
type Hover = { kind: "node" | "link"; id: string; x: number; y: number };

function layout(flow: Flow) {
  const columns = Math.max(...flow.nodes.map((n) => n.column)) + 1;
  const byColumn = Array.from({ length: columns }, (_, c) => flow.nodes.filter((n) => n.column === c));
  const total = flow.nodes.find((n) => n.column === 0)?.value ?? 1;
  const xOf = (c: number) => LEFT + ((W - LEFT - RIGHT) * c) / Math.max(1, columns - 1);

  // Scale so the root fills the height left after labels need their room in the busiest column.
  const roomFor = (nodes: FlowNode[]) => nodes.reduce((sum, n) => sum + (n.tone === "via" ? GAP : LABEL_H), 0);
  const base = Math.max(260, ...byColumn.map((c) => roomFor(c) + PAD_Y * 2));
  const k = (base - PAD_Y * 2 - GAP * 2) / total;

  // Stack each column (labels need their room), then centre it on the nodes that feed it.
  const stacks = byColumn.map((nodes) => {
    let prev: { y: number; h: number; tone: FlowTone } | undefined;
    return nodes.map((n) => {
      const h = Math.max(3, n.value * k);
      let y = prev ? prev.y + prev.h + GAP : 0;
      if (prev && prev.tone !== "via" && n.tone !== "via") y = Math.max(y, prev.y + prev.h / 2 + LABEL_H - h / 2);
      prev = { y, h, tone: n.tone };
      return { n, y, h };
    });
  });
  const extent = (col: { y: number; h: number }[]) => {
    const last = col.at(-1);
    return last ? last.y + Math.max(last.h, LABEL_H / 2) : 0;
  };
  const H = Math.max(base, ...stacks.map((c) => extent(c) + PAD_Y * 2));
  const placed = new Map<string, Placed>();
  stacks.forEach((col) => {
    const ids = new Set(col.map((c) => c.n.id));
    const feeders = flow.links.filter((l) => ids.has(l.target)).flatMap((l) => placed.get(l.source) ?? []);
    const centre = feeders.length
      ? (Math.min(...feeders.map((f) => f.y)) + Math.max(...feeders.map((f) => f.y + f.h))) / 2
      : H / 2;
    const size = extent(col);
    const top = Math.min(Math.max(PAD_Y, centre - size / 2), H - PAD_Y - size);
    for (const c of col) placed.set(c.n.id, { ...c.n, x: xOf(c.n.column), y: top + c.y, h: c.h });
  });

  const outUsed = new Map<string, number>();
  const inUsed = new Map<string, number>();
  const bands: Band[] = [];
  const byTarget = [...flow.links].sort(
    (a, b) => flow.nodes.findIndex((n) => n.id === a.source) - flow.nodes.findIndex((n) => n.id === b.source),
  );
  const inOffset = new Map<string, number>();
  for (const l of byTarget) {
    const t = placed.get(l.target);
    if (!t) continue;
    const used = inUsed.get(t.id) ?? 0;
    inOffset.set(`${l.source}>${l.target}`, used);
    inUsed.set(t.id, used + (t.h * l.value) / t.value);
  }
  for (const l of flow.links) {
    const source = placed.get(l.source);
    const target = placed.get(l.target);
    if (!source || !target) continue;
    const s0 = source.y + (outUsed.get(source.id) ?? 0);
    const sh = (source.h * l.value) / source.value;
    outUsed.set(source.id, (outUsed.get(source.id) ?? 0) + sh);
    const t0 = target.y + (inOffset.get(`${l.source}>${l.target}`) ?? 0);
    const th = (target.h * l.value) / target.value;
    const x0 = source.x + (source.tone === "via" ? NODE_W / 2 : NODE_W);
    const x1 = target.x + (target.tone === "via" ? NODE_W / 2 : 0);
    const xm = (x0 + x1) / 2;
    const d = `M${x0},${s0} C${xm},${s0} ${xm},${t0} ${x1},${t0} L${x1},${t0 + th} C${xm},${t0 + th} ${xm},${s0 + sh} ${x0},${s0 + sh} Z`;
    // A band through an invisible node reads as one band: hover and colour come from its real ends.
    const realSource = source.tone === "via" ? flow.links.find((x) => x.target === source.id)?.source : source.id;
    const realTarget = target.tone === "via" ? flow.links.find((x) => x.source === target.id)?.target : target.id;
    const shown = placed.get(realTarget ?? "") ?? target;
    bands.push({
      id: `${l.source}>${l.target}`,
      hoverId: `${realSource}>${realTarget}`,
      source: placed.get(realSource ?? "") ?? source,
      target: shown,
      value: l.value,
      d,
    });
  }
  return { H, nodes: [...placed.values()], bands, total };
}

export function FlowChart({ flow }: { flow: Flow }) {
  const { H, nodes, bands, total } = useMemo(() => layout(flow), [flow]);
  const [hover, setHover] = useState<Hover | null>(null);
  const pct = (v: number) => `${Math.round((v / total) * 100)}% of sent`;

  const lit = (id: string) => {
    if (!hover) return true;
    if (hover.kind === "link") return hover.id === id || hover.id.split(">").includes(id);
    const band = bands.find((b) => b.hoverId === id);
    return id === hover.id || (band ? [band.source.id, band.target.id].includes(hover.id) : id.split(">").includes(hover.id));
  };
  const tip = (() => {
    if (!hover) return null;
    if (hover.kind === "node") {
      const n = nodes.find((x) => x.id === hover.id);
      return n && { title: n.label, line: `${n.value} · ${pct(n.value)}` };
    }
    const b = bands.find((x) => x.hoverId === hover.id);
    return b && { title: `${b.source.label} → ${b.target.label}`, line: `${b.value} of ${b.source.value} · ${pct(b.value)}` };
  })();
  const at = (e: React.PointerEvent, kind: Hover["kind"], id: string) => {
    const box = e.currentTarget.closest("[data-flow]")!.getBoundingClientRect();
    setHover({ kind, id, x: e.clientX - box.left, y: e.clientY - box.top });
  };

  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <div data-flow className="relative min-w-[720px]" onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label="Where applications went, stage by stage">
          {bands.map((b) => (
            <path
              key={b.id}
              d={b.d}
              fill={TONE[b.target.tone]}
              style={{ opacity: lit(b.hoverId) ? (hover?.id === b.hoverId ? 0.6 : "var(--flow-opacity)") : 0.15 }}
              className="cursor-default transition-opacity"
              onPointerMove={(e) => at(e, "link", b.hoverId)}
            />
          ))}
          {nodes.filter((n) => n.tone !== "via").map((n) => {
            const left = n.column === 0;
            const tx = left ? n.x - 12 : n.x + NODE_W + 12;
            return (
              <g
                key={n.id}
                tabIndex={0}
                aria-label={`${n.label}: ${n.value}, ${pct(n.value)}`}
                className="outline-none transition-opacity"
                style={{ opacity: lit(n.id) ? 1 : 0.55 }}
                onPointerMove={(e) => at(e, "node", n.id)}
                onFocus={() => setHover({ kind: "node", id: n.id, x: ((n.x + (left ? 0 : 40)) / W) * 100, y: -1 })}
                onBlur={() => setHover(null)}
              >
                <rect x={n.x - 6} y={Math.min(n.y, n.y + n.h / 2 - LABEL_H / 2)} width={left ? 18 : 110} height={Math.max(n.h, LABEL_H)} fill="transparent" />
                <rect x={n.x} y={n.y} width={NODE_W} height={n.h} rx={3} className="fill-ink" />
                <text x={tx} y={n.y + n.h / 2 - 3} textAnchor={left ? "end" : "start"} className="fill-ink text-[17px] font-semibold tabular-nums" style={HALO}>
                  {n.value}
                </text>
                <text x={tx} y={n.y + n.h / 2 + 14} textAnchor={left ? "end" : "start"} className="fill-ink-2 text-[13px]" style={HALO}>
                  {n.label}
                </text>
              </g>
            );
          })}
        </svg>
        {tip && hover && (
          <div
            role="tooltip"
            className={`pointer-events-none absolute z-10 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs whitespace-nowrap shadow-lg ${
              hover.y >= 0 && hover.y < 64 ? "-translate-x-1/2" : "-translate-x-1/2 -translate-y-full"
            }`}
            style={
              hover.y < 0
                ? { left: `clamp(80px, ${hover.x}%, calc(100% - 80px))`, top: 0 }
                : { left: `clamp(80px, ${hover.x}px, calc(100% - 80px))`, top: hover.y < 64 ? hover.y + 18 : hover.y - 10 }
            }
          >
            <p className="font-medium">{tip.title}</p>
            <p className="text-ink-2 tabular-nums">{tip.line}</p>
          </div>
        )}
      </div>
    </div>
  );
}
