import { PublicHeader } from "@/components/PublicHeader";
import { authConfigured } from "@/lib/session";

export function AuthCard({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <>
      <PublicHeader />
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_22rem] md:gap-16">
        <h1 className="page-title sm:text-7xl">{title}</h1>
        <div className="border-l border-rule pl-6">
          <p className="text-[15px] leading-snug">{subtitle}</p>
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
    </>
  );
}
