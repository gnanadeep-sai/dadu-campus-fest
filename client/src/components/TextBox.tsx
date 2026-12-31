import type { InputHTMLAttributes } from "react";
import { field } from "./styles";

type Passed = "id" | "type" | "required" | "minLength" | "placeholder" | "disabled" | "autoComplete" | "autoFocus" | "inputMode" | "aria-describedby" | "aria-label";

interface TextBoxProps extends Pick<InputHTMLAttributes<HTMLInputElement>, Passed> {
  value: string;
  limit: number; // from LIMITS, which the server uses too
  onText: (text: string) => void;
  lines?: number; // for longer text: a box with this many lines
  look?: string; // instead of the usual one
}

// A box for text with a limit. Typing stops at the limit, and a small counter says how far it is:
// always under a big box, and under a single line only once the end is near.
export function TextBox({ value, limit, onText, lines, look = `${field} font-normal`, type, ...passed }: TextBoxProps) {
  const shared = { ...passed, value, maxLength: limit, className: look };
  const isFull = value.length >= limit;
  return (
    <span className="block w-full min-w-0">
      {lines ? (
        <textarea {...shared} rows={lines} onChange={(event) => onText(event.target.value)} />
      ) : (
        <input {...shared} type={type} onChange={(event) => onText(event.target.value)} />
      )}
      {(lines || value.length >= limit * 0.75) && (
        // Hidden from screen readers, which would read it as part of the field's name.
        <span aria-hidden="true" className={`block text-right text-xs font-normal tabular-nums ${isFull ? "text-danger-ink" : "text-ink-soft"}`}>
          {value.length}/{limit}
        </span>
      )}
    </span>
  );
}
