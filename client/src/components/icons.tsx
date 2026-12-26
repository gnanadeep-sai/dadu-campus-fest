const iconClass = "size-4 fill-none stroke-current stroke-2";

export function FilterIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinejoin="round" className={filled ? `${iconClass} fill-current` : iconClass}>
      <path d="M3 5h18l-7 8v6l-4 2v-8L3 5Z" />
    </svg>
  );
}

const arrows = { left: "m15 5-7 7 7 7", right: "m9 5 7 7-7 7", down: "m5 9 7 7 7-7" };

export function ArrowIcon({ direction }: { direction: keyof typeof arrows }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
      <path d={arrows[direction]} />
    </svg>
  );
}

export function DeleteIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label="Cannot be edited" className="size-3.5 shrink-0 fill-slate-500">
      <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-.5V4.500A3.500 3.500 0 0 0 8 1Zm2 6H6V4.500a2 2 0 1 1 4 0V7Z" />
    </svg>
  );
}
