import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { currentUser, safeNext } from "@/lib/auth";

export const metadata = { title: "Log in · Job Tracker" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next, error } = await searchParams;
  const nextPath = safeNext(next);
  if (await currentUser()) redirect(nextPath);

  return (
    <AuthCard title="Welcome back." subtitle="Log in to see your applications.">
      <GoogleSignIn next={nextPath} error={typeof error === "string" ? error : undefined} />
    </AuthCard>
  );
}
