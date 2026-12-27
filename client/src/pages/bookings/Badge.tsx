const looks = {
  quiet: "bg-subtle text-ink-soft",
  good: "bg-brand-tint text-brand-ink",
  bad: "bg-danger-tint text-danger-ink",
};

export function Badge({ label, look }: { label: string; look: keyof typeof looks }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${looks[look]}`}>{label}</span>;
}
