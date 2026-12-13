import { AuthCard } from "@/components/AuthCard";
import { ForgotForm } from "@/components/LoginForm";

export const metadata = { title: "Forgot password · Job Tracker" };

export default function ForgotPage() {
  return (
    <AuthCard title="Forgot your password?" subtitle="Enter the email on your account and we'll send you a link to choose a new one.">
      <ForgotForm />
    </AuthCard>
  );
}
