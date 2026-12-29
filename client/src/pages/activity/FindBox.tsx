import { type FindKind, LIMITS, type Named } from "@fest/shared";
import { type KeyboardEvent, useId, useState } from "react";
import { field, popup } from "../../components/styles";
import { useFind, useSettled } from "../../lib/activity";

interface FindBoxProps {
  label: string;
  kind: FindKind;
  chosen: Named | undefined;
  onChange: (id: string | undefined) => void;
}

// Finds one person, event or venue while typing. Once chosen, it shows the name with a × to clear it.
export function FindBox({ label, kind, chosen, onChange }: FindBoxProps) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0); // which one the arrow keys are on
  const found = useFind(kind, useSettled(text.trim())).data ?? [];

  function choose(one: Named | undefined) {
    if (!one) return;
    onChange(one.id);
    setText("");
    setOpen(false);
  }
  function handleKey(event: KeyboardEvent) {
    if (event.key === "Escape") setOpen(false);
    if (event.key === "ArrowDown") setAt(Math.min(at + 1, found.length - 1));
    if (event.key === "ArrowUp") setAt(Math.max(at - 1, 0));
    if (event.key === "Enter" && open) choose(found[at]);
    if (["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) event.preventDefault();
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {chosen ? (
        <div className={`${field} flex items-center justify-between gap-2 border-brand-ink bg-brand-tint text-brand-ink`}>
          <span className="truncate font-medium">{chosen.name}</span>
          <button id={id} type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => onChange(undefined)} className="shrink-0 px-1 text-lg leading-none">
            ×
          </button>
        </div>
      ) : (
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-activedescendant={open && found[at] ? `${id}-${at}` : undefined}
          autoComplete="off"
          placeholder={kind === "person" ? "Anyone" : "Any"}
          value={text}
          maxLength={LIMITS.search}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKey}
          onChange={(event) => {
            setText(event.target.value);
            setAt(0);
            setOpen(true);
          }}
          className={field}
        />
      )}
      {open && !chosen && (
        <ul id={`${id}-list`} role="listbox" aria-label={label} className={`${popup} absolute top-full z-20 mt-1 max-h-64 w-full overflow-y-auto p-1`}>
          {found.length === 0 && <li className="px-2 py-1.5 text-ink-soft">Nothing found</li>}
          {found.map((one, i) => (
            <li
              key={one.id}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === at}
              // Before the box loses the focus, which closes the list.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(one)}
              className={`cursor-pointer rounded px-2 py-1.5 hover:bg-subtle ${i === at ? "bg-subtle" : ""}`}
            >
              <span className="block truncate font-medium">{one.name}</span>
              {one.about && <span className="block truncate text-xs text-ink-soft">{one.about}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
