import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationForm } from "@/components/ApplicationForm";
import { getApplication, listCvs, listFolders } from "@/lib/db";

export default async function EditApplicationPage({ params }: PageProps<"/applications/[id]/edit">) {
  const { id } = await params;
  const [application, cvs, folders] = await Promise.all([getApplication(Number(id)), listCvs(), listFolders()]);
  if (!application) notFound();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href={`/applications/${application.id}`} className="text-sm text-ink-2 hover:text-ink">
          ← {application.company}
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Edit application</h1>
      </div>
      <ApplicationForm application={application} cvs={cvs} folders={folders} />
    </div>
  );
}
