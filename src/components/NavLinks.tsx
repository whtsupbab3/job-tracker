"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { logout } from "@/app/auth-actions";
import { ThemeToggle } from "@/components/ThemeToggle";

const LINKS = [
  { href: "/", label: "Applications" },
  { href: "/stats", label: "Statistics" },
];

const onChrome = "text-chrome-ink/70 hover:bg-white/10 hover:text-chrome-ink";

export function NavLinks({ username }: { username?: string | null }) {
  const pathname = usePathname();
  const folder = useSearchParams().get("folder");
  return <NavLinksView pathname={pathname} username={username} folder={pathname === "/" ? folder : null} />;
}

export function NavLinksView({
  pathname,
  username,
  folder,
}: {
  pathname?: string;
  username?: string | null;
  folder?: string | null;
}) {
  const isActive = (href: string) =>
    !pathname ? false : href === "/" ? pathname === "/" || pathname.startsWith("/applications") : pathname.startsWith(href);

  return (
    <>
      <nav className="flex min-w-0 items-center sm:gap-1">
        {LINKS.map((l) => {
          const active = isActive(l.href);
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-current={active ? "page" : undefined}
              className={`rounded-full px-2 py-1.5 text-[13px] whitespace-nowrap underline-offset-[6px] transition-colors sm:px-3 sm:text-sm ${
                active ? "text-chrome-ink underline decoration-1" : "text-chrome-ink/60 hover:text-chrome-ink"
              }`}
            >
              {l.label}
            </Link>
          );
        })}
      </nav>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
        <Link
          href={folder && /^\d+$/.test(folder) ? `/applications/new?folder=${folder}` : "/applications/new"}
          className="btn-primary h-10 w-10 px-0 sm:w-auto sm:px-5"
          aria-label="Add application"
        >
          <svg viewBox="0 0 16 16" className="size-4 sm:hidden" aria-hidden>
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" fill="none" />
          </svg>
          <span className="hidden sm:inline">Add application</span>
        </Link>

        <span className="hidden sm:block">
          <ThemeToggle className={onChrome} />
        </span>

        {username && (
          <>
            <Link
              href="/account"
              title="Account"
              className="flex items-center gap-2 rounded-full transition-colors hover:bg-white/10 sm:pr-3"
            >
              <span
                className="grid size-9 place-items-center rounded-full bg-white/10 text-sm font-medium text-chrome-ink uppercase"
                aria-hidden
              >
                {username[0]}
              </span>
              <span className="hidden text-sm text-chrome-ink/80 lg:inline">{username}</span>
              <span className="sr-only">Account</span>
            </Link>
            <form action={logout}>
              <button title="Log out" aria-label="Log out" className={`grid size-9 place-items-center rounded-full transition-colors ${onChrome}`}>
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
          </>
        )}
      </div>
    </>
  );
}
