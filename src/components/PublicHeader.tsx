import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export function PublicHeader() {
  return (
    <header className="px-3 pt-3 sm:px-6">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 rounded-full bg-chrome py-2 pr-2 pl-3 text-chrome-ink shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)] ring-1 ring-white/10">
        <Link href="/welcome" className="flex items-center gap-2.5">
          <Logo />
          <span className="text-[15px] font-medium tracking-tight">Job Tracker</span>
        </Link>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <ThemeToggle className="text-chrome-ink/70 hover:bg-white/10 hover:text-chrome-ink" />
          <Link href="/login" className="hidden rounded-full px-3 py-1.5 text-sm text-chrome-ink/70 hover:text-chrome-ink sm:block">
            Log in
          </Link>
          <Link href="/register" className="btn-primary h-10 px-5">
            Get started
          </Link>
        </div>
      </div>
    </header>
  );
}
