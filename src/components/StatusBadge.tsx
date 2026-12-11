import { STATUS_TONE, type Status, type Tone } from "@/lib/constants";

export const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-baseline",
  info: "bg-accent",
  progress: "bg-progress",
  good: "bg-good",
  bad: "bg-bad",
  muted: "bg-ink-2/50",
};

/** Dot + label, never colour alone. */
export function StatusBadge({ status }: { status: Status }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-2 py-0.5 text-xs font-medium whitespace-nowrap">
      <span className={`size-2 rounded-full ${TONE_DOT[STATUS_TONE[status]]}`} aria-hidden />
      {status}
    </span>
  );
}
