import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/Logo";
import { NavLinks, NavLinksView } from "@/components/NavLinks";
import { currentUser } from "@/lib/auth";

async function Nav() {
  return <NavLinks username={await currentUser()} />;
}

export default function TrackerLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="sticky top-0 z-20 px-3 pt-3 sm:px-6">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 rounded-full bg-chrome py-2 pr-2 pl-2 text-chrome-ink shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)] ring-1 ring-white/10 sm:gap-4 sm:pl-3">
          <Link href="/" className="flex shrink-0 items-center gap-2.5 pr-1">
            <Logo />
            <span className="hidden text-[15px] font-medium tracking-tight md:inline">Job Tracker</span>
          </Link>
          <Suspense fallback={<NavLinksView />}>
            <Nav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-12 pb-16 sm:px-6">{children}</main>
    </>
  );
}
