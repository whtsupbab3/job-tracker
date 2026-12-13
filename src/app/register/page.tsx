import { redirect } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";
import { RegisterForm } from "@/components/LoginForm";
import { currentUser } from "@/lib/auth";

export const metadata = { title: "Sign up · Job Tracker" };

export default async function RegisterPage() {
  if (await currentUser()) redirect("/");
  return (
    <AuthCard title="Start tracking your search." subtitle="Create an account. Your applications and CVs are visible only to you.">
      <RegisterForm />
    </AuthCard>
  );
}
