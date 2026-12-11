import { ApplicationForm } from "@/components/ApplicationForm";
import { listCvs } from "@/lib/db";

export default async function NewApplicationPage() {
  const cvs = await listCvs();
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add application</h1>
        <p className="mt-1 text-sm text-ink-2">Paste the posting link, attach the CV you sent, and jot down anything worth remembering.</p>
      </div>
      <ApplicationForm cvs={cvs} />
    </div>
  );
}
