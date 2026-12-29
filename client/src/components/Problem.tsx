// Why the last action in a panel was refused, above its list.
export function Problem({ error }: { error: Error | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="shrink-0 border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
      {error.message}
    </p>
  );
}
