import { authConfigured } from "@/lib/session";

/** Card for login and sign-up. */
export function AuthCard({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <div className="card w-full max-w-sm p-8">
        <h1 className="text-xl font-semibold tracking-tight">Job Tracker</h1>
        <p className="mt-1 text-sm text-ink-2">{subtitle}</p>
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
