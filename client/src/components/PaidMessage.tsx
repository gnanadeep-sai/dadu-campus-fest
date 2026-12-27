import { MenuIcon } from "./icons";

// Shown to both sides after a payment, so they see the same thing.
export function PaidMessage({ amount, details, after }: { amount: string; details: string; after?: string }) {
  return (
    <div role="status" className="py-6 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-brand-tint text-brand-ink [&>svg]:size-7">
        <MenuIcon name="tick" />
      </span>
      <p className="mt-4 text-3xl font-bold tabular-nums">{amount}</p>
      <p className="mt-1 wrap-break-word">{details}</p>
      {after && <p className="mt-1 text-sm text-ink-soft tabular-nums">{after}</p>}
    </div>
  );
}
