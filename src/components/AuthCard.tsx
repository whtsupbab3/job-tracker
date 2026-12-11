import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { authConfigured } from "@/lib/session";

/** Card for login and sign-up. */
export function AuthCard({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="card w-full max-w-sm p-8">
        <div className="flex items-start justify-between gap-4">
          <h1 className="flex items-center gap-2.5 text-xl font-semibold tracking-tight">
            <Logo className="size-9" />
            Job Tracker
          </h1>
          <div className="-mr-2">
            <ThemeToggle />
          </div>
        </div>
        <p className="mt-3 text-sm text-ink-2">{subtitle}</p>
        {authConfigured() ? (
          children
        ) : (
          <p role="alert" className="mt-6 rounded-md border border-bad/30 bg-bad/10 px-3 py-2 text-sm text-bad">
            Login isn&apos;t configured yet. Set the <code className="font-mono">SESSION_SECRET</code> environment
            variable and restart the app.
          </p>
        )}
      </div>
    </main>
  );
}
