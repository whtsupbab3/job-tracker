import { ImportForm } from "@/components/UploadForms";

export default function ImportPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Import from a spreadsheet</h1>
        <p className="mt-1 text-sm text-ink-2">
          In Google Sheets choose <strong className="font-medium text-ink">File → Download → Comma-separated values (.csv)</strong>,
          then upload it here. Rows above the header (like a totals row) are skipped.
        </p>
      </div>
      <div className="card space-y-2 p-5 text-sm">
        <h2 className="font-medium">Recognised columns</h2>
        <p className="text-ink-2">
          Company (required) · Position · Status · Next step · Applied on · Term · Location · Notes · Link. Column order
          doesn&apos;t matter and other columns are ignored. Statuses like &ldquo;Rejected&rdquo;, &ldquo;Team
          matching&rdquo; or &ldquo;Waitlisted&rdquo; are matched automatically. CSV exports drop hyperlinks, so add
          posting links afterwards or include a Link column.
        </p>
      </div>
      <ImportForm />
    </div>
  );
}
