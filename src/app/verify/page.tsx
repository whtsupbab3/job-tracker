import Link from "next/link";
import { AuthCard } from "@/components/AuthCard";
import { ConfirmForm } from "@/components/LoginForm";
import { peekToken } from "@/lib/users";

export const metadata = { title: "Confirm your email · Job Tracker" };

export default async function VerifyPage({ searchParams }: PageProps<"/verify">) {
  const { token } = await searchParams;
  const row = typeof token === "string" ? await peekToken(token, "verify") : undefined;
  if (!row || typeof token !== "string") {
    return (
      <AuthCard title="Link expired." subtitle="This confirmation link has expired or was already used.">
        <p className="mt-6 text-sm text-ink-2">
          <Link href="/login" className="text-link hover:underline">
            Log in
          </Link>{" "}
          and we&apos;ll send a fresh one if your email still needs confirming.
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Confirm your email." subtitle={`Confirm ${row.email} for the account “${row.username}”.`}>
      <ConfirmForm token={token} />
    </AuthCard>
  );
}
