import Link from "next/link";
import { PublicHeader } from "@/components/PublicHeader";

export const metadata = { title: "Job Tracker · Keep your job search in one place" };

const FEATURES = [
  { title: "Every application", text: "Posting link, status, next step and notes, in one table." },
  { title: "The CV you sent", text: "Attach the exact version you applied with to each application." },
  { title: "How it's going", text: "See your pipeline, reply rate and pace at a glance." },
];

const RIBBON = Array.from({ length: 56 }, (_, i) => {
  const t = i / 55;
  const d = `M ${180 + t * 260} 520 C ${420 + t * 140} ${300 - t * 120}, ${620 + t * 260} ${60 + t * 160}, 1260 ${20 + t * 300}`;
  return { d, light: i % 2 === 0 };
});

export default function WelcomePage() {
  return (
    <div className="flex flex-1 flex-col pb-16">
      <PublicHeader />

      <section className="mx-auto mt-14 grid w-full max-w-6xl gap-8 px-4 sm:mt-20 sm:px-6 md:grid-cols-[1fr_18rem] md:gap-12">
        <h1 className="text-5xl leading-[1.02] font-light tracking-[-0.035em] text-balance sm:text-7xl">
          Keep your whole job search in one place.
        </h1>
        <div className="flex flex-col justify-between gap-6 border-l border-rule">
          <p className="pt-1 pl-4 text-[15px] leading-snug">
            Save each posting with the CV you sent and a few notes. Know what to follow up on, and see how your search
            is really going.
          </p>
          <Link href="/register" className="btn-block w-full">
            Get started
            <span aria-hidden>→</span>
          </Link>
        </div>
      </section>

      <div className="relative mx-3 mt-10 h-40 overflow-hidden rounded-3xl bg-accent/30 sm:mx-6 dark:bg-accent/15 sm:h-56">
        <svg viewBox="0 40 1200 340" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full dark:opacity-45" aria-hidden>
          {RIBBON.map((l, i) => (
            <path
              key={i}
              d={l.d}
              fill="none"
              stroke={l.light ? "#ffffff" : "var(--accent)"}
              strokeOpacity={l.light ? 0.7 : 0.55}
              strokeWidth={l.light ? 1.6 : 1}
            />
          ))}
        </svg>
      </div>

      <ul className="mx-auto mt-14 grid w-full max-w-6xl gap-8 px-4 sm:grid-cols-3 sm:px-6">
        {FEATURES.map((f) => (
          <li key={f.title} className="border-t border-rule pt-4">
            <h2 className="text-[15px] font-medium">{f.title}</h2>
            <p className="mt-1.5 text-sm text-ink-2">{f.text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
