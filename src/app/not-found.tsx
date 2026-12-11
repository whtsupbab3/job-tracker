import Link from "next/link";

export default function NotFound() {
  return (
    <div className="card mx-auto max-w-md p-10 text-center">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="mt-2 text-sm text-ink-2">That application or CV doesn&apos;t exist (it may have been deleted).</p>
      <Link href="/" className="btn-ghost mt-6">
        Back to applications
      </Link>
    </div>
  );
}
