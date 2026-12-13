import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
      <h1 className="page-title">Not found.</h1>
      <p className="mt-4 text-lg text-ink-2">That application or CV doesn&apos;t exist (it may have been deleted).</p>
      <Link href="/" className="btn-ghost mt-8">
        Back to applications
      </Link>
    </div>
  );
}
