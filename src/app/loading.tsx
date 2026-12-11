export default function Loading() {
  return (
    <div className="animate-pulse space-y-4" aria-label="Loading">
      <div className="h-8 w-48 rounded-md bg-surface-2" />
      <div className="h-4 w-72 rounded-md bg-surface-2" />
      <div className="card h-96" />
    </div>
  );
}
