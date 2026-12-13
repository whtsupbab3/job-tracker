import { notFound } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireUser } from "@/lib/auth";
import { getUser } from "@/lib/users";

export const metadata = { title: "Account · Job Tracker" };

export default async function AccountPage() {
  const me = await requireUser();
  const user = await getUser(me);
  if (!user) notFound();

  return (
    <div className="space-y-10">
      <div className="grid gap-6 md:grid-cols-[1fr_17rem] md:gap-10">
        <h1 className="page-title sm:text-6xl">Account</h1>
        <p className="border-l border-rule pt-0.5 pl-4 text-[15px] leading-snug">
          Signed in as <strong className="font-medium">{me}</strong>.
        </p>
      </div>

      <div className="grid gap-6">
        <section className="card p-6">
          <h2 className="text-lg font-medium">Google account</h2>
          <p className="mt-1 text-sm text-ink-2">
            {user.google_sub && user.email ? (
              <>
                You sign in with <span className="text-ink">{user.email}</span>.
              </>
            ) : (
              <>
                Sign in with the Google account for <span className="text-ink">{user.email ?? "your email"}</span> to link it.
              </>
            )}
          </p>
        </section>

        <section className="card flex items-center justify-between gap-4 p-6">
          <div>
            <h2 className="text-lg font-medium">Appearance</h2>
            <p className="mt-1 text-sm text-ink-2">Switch between the light and dark theme.</p>
          </div>
          <ThemeToggle className="border border-line text-ink hover:bg-surface-2" />
        </section>
      </div>
    </div>
  );
}
