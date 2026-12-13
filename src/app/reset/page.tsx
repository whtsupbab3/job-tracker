import Link from "next/link";
import { AuthCard } from "@/components/AuthCard";
import { ResetForm } from "@/components/LoginForm";
import { peekToken } from "@/lib/users";

export const metadata = { title: "Reset password · Job Tracker" };

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const { token } = await searchParams;
  const row = typeof token === "string" ? await peekToken(token, "reset") : undefined;
  if (!row || typeof token !== "string") {
    return (
      <AuthCard title="Link expired." subtitle="Reset links work once, for one hour.">
        <p className="mt-6 text-sm text-ink-2">
          <Link href="/forgot" className="text-link hover:underline">
            Ask for a new link
          </Link>
          .
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Choose a new password." subtitle={`For the account “${row.username}”. You'll be logged out everywhere else.`}>
      <ResetForm token={token} />
    </AuthCard>
  );
}
