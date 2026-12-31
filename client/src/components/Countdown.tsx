import type { FestDates } from "@fest/shared";
import { useEffect, useState } from "react";
import { formatDates } from "../lib/time";

const SECOND = 1000;

// The dates of the fest, and how long it is until it starts. For a coloured background.
export function Countdown({ opensAt, closesAt }: FestDates) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    // Reads the clock every time instead of counting itself, so it is right again after a pause.
    const timer = setInterval(() => setNow(Date.now()), SECOND);
    return () => clearInterval(timer);
  }, []);

  const seconds = Math.ceil((Date.parse(opensAt) - now) / SECOND);
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3600) % 24;
  const parts = [
    { label: days === 1 ? "day" : "days", value: days },
    { label: hours === 1 ? "hour" : "hours", value: hours },
    { label: "min", value: Math.floor(seconds / 60) % 60 },
    { label: "sec", value: seconds % 60 },
  ];
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 sm:max-w-sm">
        <span className="text-3xl font-extrabold tracking-tight">{formatDates(opensAt, closesAt)}</span>
        {seconds > 0 && <span className="text-white/90">Starts in</span>}
      </p>
      {seconds > 0 ? (
        <>
          {/* Screen readers get one sentence without the seconds, instead of digits that keep changing */}
          <p className="sr-only">
            {days} days, {hours} hours, {parts[2]?.value} minutes
          </p>
          <div aria-hidden="true" className="mt-3 grid max-w-sm grid-cols-4 gap-2 text-center">
            {parts.map(({ label, value }, place) => (
              <div key={place}>
                <p className="flex justify-center rounded-xl bg-white py-3 text-4xl leading-none font-extrabold tabular-nums text-brand shadow-lg shadow-indigo-950/30 sm:text-5xl">
                  {[...String(value).padStart(2, "0")].map((digit, index) => (
                    <Digit key={index} digit={digit} />
                  ))}
                </p>
                <p className="mt-2 text-sm font-medium">{label}</p>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-3 w-fit rounded-xl bg-white px-4 py-2 text-2xl font-extrabold tracking-tight text-brand">
          {now < Date.parse(closesAt) ? "On now" : "The fest is over"}
        </p>
      )}
    </div>
  );
}

// One digit. When it changes, the old one rolls out at the bottom while the new one comes from the top.
function Digit({ digit }: { digit: string }) {
  const [shown, setShown] = useState<{ now: string; before: string | null }>({ now: digit, before: null });
  if (shown.now !== digit) setShown({ now: digit, before: shown.now });
  return (
    // The key starts the movement again for each new digit
    <span key={shown.now} className="relative block overflow-hidden">
      <span className={`block ${shown.before === null ? "" : "motion-safe:animate-digit-in"}`}>{shown.now}</span>
      {shown.before !== null && <span className="absolute inset-0 translate-y-full motion-safe:animate-digit-out">{shown.before}</span>}
    </span>
  );
}
