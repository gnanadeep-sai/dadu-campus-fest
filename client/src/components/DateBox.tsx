import { istTime } from "@fest/shared";
import { formatDay } from "../lib/time";
import { MenuIcon } from "./icons";

interface DateBoxProps {
  value: string; // such as 2026-12-26
  onChange: (day: string) => void;
  label?: string; // for screen readers, when no visible label is around it
  min?: string;
  max?: string;
  className?: string;
}

// Browsers show dates in their own format, which cannot be changed. So the real date input lies
// on top, invisible, and our own text shows through. The calendar and the keyboard still work.
export function DateBox({ value, onChange, label, min, max, className = "" }: DateBoxProps) {
  return (
    <span
      className={`relative flex h-10 items-center justify-between gap-2 rounded-md border border-line-strong bg-surface px-3 font-normal whitespace-nowrap focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-brand-ink ${className}`}
    >
      <span aria-hidden="true">{formatDay(istTime(value).toISOString())}</span>
      <span className="text-ink-faint">
        <MenuIcon name="calendar" />
      </span>
      <input
        type="date"
        aria-label={label}
        required
        min={min}
        max={max}
        value={value}
        // Clearing the box gives an empty text, which is not a day.
        onChange={(event) => event.target.value && onChange(event.target.value)}
        onClick={(event) => event.currentTarget.showPicker()}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </span>
  );
}
