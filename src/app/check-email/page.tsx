import { AuthCard } from "@/components/AuthCard";
import { ResendForm } from "@/components/LoginForm";

export const metadata = { title: "Check your inbox · Job Tracker" };

export default async function CheckEmailPage({ searchParams }: PageProps<"/check-email">) {
  const { email } = await searchParams;
  const to = typeof email === "string" ? email : "";
  return (
    <AuthCard
      title="Check your inbox."
      subtitle={`We sent a confirmation link to ${to || "your email"}. Click it to finish signing up. It works for 24 hours.`}
    >
      {to && <ResendForm email={to} />}
    </AuthCard>
  );
}
