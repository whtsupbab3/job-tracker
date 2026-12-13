import { notFound } from "next/navigation";
import { EmailForm, PasswordForm } from "@/components/AccountForms";
import { ThemeToggle } from "@/components/ThemeToggle";
import { requireUser } from "@/lib/auth";
import { getUser, pendingEmail } from "@/lib/users";

export const metadata = { title: "Account · Job Tracker" };

export default async function AccountPage() {
  const me = await requireUser();
  const [user, pending] = await Promise.all([getUser(me), pendingEmail(me)]);
  if (!user) notFound();
  const confirmed = user.email && user.email_verified_at ? user.email : null;

  return (
    <div className="space-y-10">
      <div className="grid gap-6 md:grid-cols-[1fr_17rem] md:gap-10">
        <h1 className="page-title sm:text-6xl">Account</h1>
        <p className="border-l border-rule pt-0.5 pl-4 text-[15px] leading-snug">
          Signed in as <strong className="font-medium">{me}</strong>.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="card space-y-5 p-6">
          <div>
            <h2 className="text-lg font-medium">Email</h2>
            <p className="mt-1 text-sm text-ink-2">
              {confirmed ? (
                <>
                  <span className="text-ink">{confirmed}</span> · confirmed. Used to reset your password.
                </>
              ) : (
                "No email yet. Add one so you can reset your password if you forget it."
              )}
            </p>
            {pending && pending !== confirmed && (
              <p className="mt-2 text-sm text-ink-2">
                Waiting for you to confirm <span className="text-ink">{pending}</span>. Check that inbox.
              </p>
            )}
          </div>
          <EmailForm current={confirmed} />
        </section>

        <section className="card space-y-5 p-6">
          <div>
            <h2 className="text-lg font-medium">Password</h2>
            <p className="mt-1 text-sm text-ink-2">Changing it logs you out on other devices.</p>
          </div>
          <PasswordForm />
        </section>

        <section className="card flex items-center justify-between gap-4 p-6 md:col-span-2">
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
