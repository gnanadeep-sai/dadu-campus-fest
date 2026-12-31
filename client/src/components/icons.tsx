const iconClass = "size-4 shrink-0 fill-none stroke-current stroke-2";
const largeIcon = "size-4.5 shrink-0 fill-none stroke-current stroke-2";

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

export function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className={iconClass}>
      <path d="M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 16 16" role="img" aria-label="Cannot be edited" className="size-3.5 shrink-0 fill-ink-faint">
      <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1h-.5V4.500A3.500 3.500 0 0 0 8 1Zm2 6H6V4.500a2 2 0 1 1 4 0V7Z" />
    </svg>
  );
}

export function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className="size-5 fill-none stroke-current stroke-2">
      <path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15L6 16Zm4 5h4" />
    </svg>
  );
}

export function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className={largeIcon}>
      <path d="M20 12a8 8 0 1 1-2.3-5.7L20 8.6M20 4v4.6h-4.6" />
    </svg>
  );
}

export function PrintIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className={largeIcon}>
      <path d="M7 8V3h10v5M7 17H4V8h16v9h-3M7 14h10v7H7v-7Z" />
    </svg>
  );
}

export function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" className={largeIcon}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 3v2m0 14v2M3 12h2m14 0h2M5.600 5.600 7 7m10 10 1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400" />
    </svg>
  );
}

export function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinejoin="round" className={largeIcon}>
      <path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500Z" />
    </svg>
  );
}

export const menuIcons = {
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 8c.6-3.500 3.800-5 8-5s7.400 1.500 8 5",
  palette: "M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2.200-.6-1.400.2-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10ZM7.500 12h.01M9.500 7.800h.01M14.500 7.800h.01",
  calendar: "M4 6h16v14H4V6Zm0 4h16M8 3v4m8-4v4",
  screen: "M4 5h16v11H4V5Zm5 15h6m-3-4v4",
  tick: "m5 12.500 4.500 4.500L19 7.500",
  leave: "M10 4H5v16h5m5-4 4-4-4-4m4 4H10",
  home: "m4 11 8-7 8 7v9h-5v-6H9v6H4v-9Z",
  room: "M6 21V4h12v17M3 21h18M14 12h.01",
  gate: "M4 12h11m-4-4 4 4-4 4M20 4v16",
  pass: "M4 4h6v6H4V4Zm10 0h6v6h-6V4ZM4 14h6v6H4v-6Zm10 0h2v2h-2v-2Zm4 4h2v2h-2v-2Z",
  wallet: "M4 7h16v12H4V7Zm0 0 11-3v3m1 6h.01",
  sales: "M5 20V10m7 10V4m7 16v-7",
  list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2",
  phone: "M6 4h3l2 5-2 1.5a11 11 0 0 0 4.5 4.5L15 13l5 2v3a2 2 0 0 1-2 2A14 14 0 0 1 4 6a2 2 0 0 1 2-2Z",
  news: "M4 10v4h3l9 5V5L7 10H4Zm15-1v6",
  plus: "M12 5v14M5 12h14",
  scan: "M4 8V4h4m8 0h4v4m0 8v4h-4m-8 0H4v-4M4 12h16",
  share: "M12 15V4M8 8l4-4 4 4M5 13v7h14v-7",
  more: "M5 12h.01M12 12h.01M19 12h.01",
};

export function MenuIcon({ name }: { name: keyof typeof menuIcons }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" strokeLinecap="round" strokeLinejoin="round" className={largeIcon}>
      <path d={menuIcons[name]} />
    </svg>
  );
}
