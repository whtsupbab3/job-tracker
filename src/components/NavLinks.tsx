"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { logout } from "@/app/auth-actions";
import { ThemeToggle } from "@/components/ThemeToggle";

const LINKS = [
  { href: "/", label: "Applications" },
  { href: "/stats", label: "Statistics" },
];

/** Highlights the current section (reads the URL at request time). */
export function NavLinks({ username }: { username?: string | null }) {
  const pathname = usePathname();
  const folder = useSearchParams().get("folder");
  return <NavLinksView pathname={pathname} username={username} folder={pathname === "/" ? folder : null} />;
}

/** Unhighlighted version, used as the prerendered fallback. */
export function NavLinksView({
  pathname,
  username,
  folder,
}: {
  pathname?: string;
  username?: string | null;
  /** Open folder, so new applications land in it. */
  folder?: string | null;
}) {
  const isActive = (href: string) =>
    !pathname ? false : href === "/" ? pathname === "/" || pathname.startsWith("/applications") : pathname.startsWith(href);

  return (
    <div className="contents sm:flex sm:min-w-0 sm:flex-1 sm:items-center sm:gap-4">
      <nav className="order-last flex w-full min-w-0 items-center gap-0.5 overflow-x-auto rounded-lg bg-surface-2 p-1 sm:order-none sm:w-auto">
        {LINKS.map((l) => {
          const active = isActive(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`flex-1 rounded-md px-3 py-1.5 text-center text-sm whitespace-nowrap transition-colors sm:flex-none ${
                active ? "bg-surface font-medium text-ink shadow-sm ring-1 ring-line" : "text-ink-2 hover:text-ink"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-3">
        <Link
          href={folder && /^\d+$/.test(folder) ? `/applications/new?folder=${folder}` : "/applications/new"}
          className="btn-primary h-9 px-3 whitespace-nowrap shadow-sm">
          <svg viewBox="0 0 16 16" className="size-4" aria-hidden>
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" fill="none" />
          </svg>
          <span className="hidden sm:inline">Add application</span>
          <span className="sm:hidden">Add</span>
        </Link>

        <ThemeToggle />

        {username && (
          <>
            <span className="h-6 w-px bg-line" aria-hidden />
            <div className="flex items-center gap-1">
              <span className="flex items-center gap-2 py-1 pr-1 pl-1">
                <span
                  className="grid size-8 place-items-center rounded-full bg-accent/12 text-sm font-semibold text-link uppercase"
                  aria-hidden
                >
                  {username[0]}
                </span>
                <span className="hidden text-sm font-medium md:inline">{username}</span>
              </span>
              <form action={logout}>
                <button
                  title="Log out"
                  aria-label="Log out"
                  className="grid size-9 place-items-center rounded-md text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden>
                    <path
                      d="M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8M12.5 13.5 16 10l-3.5-3.5M16 10H8"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
