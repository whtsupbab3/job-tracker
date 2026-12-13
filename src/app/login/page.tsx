import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { LoginForm } from "@/components/LoginForm";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Log in · Job Tracker" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const nextPath = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (await currentUser()) redirect(nextPath);

  return (
    <AuthCard title="Welcome back." subtitle="Log in to see your applications.">
      <LoginForm next={nextPath} />
    </AuthCard>
  );
}
