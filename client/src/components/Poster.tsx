import { formatTime } from "../lib/time";

// The look of the pages that visitors use: like a gig poster, one thing on each is very large.

// Long names get smaller letters, so they still leave room for the rest.
export const posterName = (name: string) =>
  `font-extrabold tracking-tight wrap-break-word ${name.length <= 18 ? "text-5xl sm:text-6xl" : name.length <= 36 ? "text-4xl sm:text-5xl" : "text-3xl"}`;

// "6:00 pm", with only the clock large.
export function BigTime({ at }: { at: string }) {
  const [clock, half] = formatTime(at).split(/\s/);
  return (
    <span className="whitespace-nowrap">
      <span className="text-3xl leading-none font-extrabold tracking-tight tabular-nums sm:text-4xl">{clock}</span>
      <span className="ml-1 text-sm font-medium text-ink-soft">{half}</span>
    </span>
  );
}
