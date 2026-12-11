import Link from "next/link";
import { Suspense } from "react";
import { NavLinks, NavLinksView } from "@/components/NavLinks";
import { currentUser } from "@/lib/auth";

/** Reads the session, so it streams in behind Suspense. */
async function Nav() {
  return <NavLinks username={await currentUser()} />;
}

export default function TrackerLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 sm:h-16 sm:flex-nowrap sm:py-0 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <span className="grid size-8 place-items-center rounded-lg bg-accent text-accent-ink shadow-sm" aria-hidden>
              <svg viewBox="0 0 20 20" className="size-[18px]">
                <path
                  d="M7 6V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 13 5v1M3.5 7.5A1.5 1.5 0 0 1 5 6h10a1.5 1.5 0 0 1 1.5 1.5v7A1.5 1.5 0 0 1 15 16H5a1.5 1.5 0 0 1-1.5-1.5zM3.5 10.5h13"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
            <span className="hidden text-[15px] font-semibold tracking-tight lg:inline">Job Tracker</span>
          </Link>
          <Suspense fallback={<NavLinksView />}>
            <Nav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </>
  );
}
