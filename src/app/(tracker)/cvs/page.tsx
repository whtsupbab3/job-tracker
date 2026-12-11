import { deleteCv } from "@/app/actions";
import { ConfirmButton } from "@/components/ConfirmButton";
import { CvUploadForm } from "@/components/UploadForms";
import { listCvs } from "@/lib/db";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export default async function CvsPage() {
  const cvs = await listCvs();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">CVs</h1>
        <p className="mt-1 text-sm text-ink-2">
          Keep each version you send out. Attach one to every application, and the statistics page compares how each version does.
        </p>
      </div>

      <CvUploadForm />

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-line text-left text-xs text-ink-2">
            <tr>
              <th className="px-4 py-3 font-medium">Version</th>
              <th className="px-4 py-3 font-medium">File</th>
              <th className="px-4 py-3 font-medium">Uploaded</th>
              <th className="px-4 py-3 text-right font-medium">Sent to</th>
              <th className="px-4 py-3 text-right font-medium">Heard back</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {cvs.map((c) => (
              <tr key={c.id}>
                <td className="px-4 py-3 font-medium">{c.label}</td>
                <td className="px-4 py-3">
                  <a href={`/api/cvs/${c.id}`} target="_blank" rel="noreferrer" className="text-accent hover:underline">
                    {c.original_name}
                  </a>
                  <span className="block text-xs text-ink-2">{formatSize(c.size)}</span>
                </td>
                <td className="px-4 py-3 tabular-nums">{c.uploaded_at.slice(0, 10)}</td>
                <td className="px-4 py-3 text-right tabular-nums">{c.used}</td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {c.used ? `${c.responded} (${Math.round((c.responded / c.used) * 100)}%)` : "—"}
                </td>
                <td className="px-4 py-3 text-right">
                  <ConfirmButton
                    action={deleteCv.bind(null, c.id)}
                    confirm={`Delete "${c.label}"? Applications that used it will keep their data but lose the attached file.`}
                    className="btn-danger px-2.5 py-1 text-xs"
                  >
                    Delete
                  </ConfirmButton>
                </td>
              </tr>
            ))}
            {cvs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-ink-2">
                  No CVs yet. Upload one above, or attach one while adding an application.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
