// Shared by every round symbol button, so they all look the same.
const symbolButton =
  "flex size-9 shrink-0 items-center justify-center rounded-full text-ink-faint disabled:opacity-40";

export const arrowButton = `${symbolButton} enabled:hover:bg-chosen enabled:hover:text-ink`;
export const deleteButton = `${symbolButton} enabled:hover:bg-danger-tint enabled:hover:text-danger-ink`;

// Controls that sit side by side in a toolbar have the same height.
export const toolbarSearch = "h-10 w-full min-w-0 rounded-md border border-line-strong bg-surface px-3";
export const toolbarButton =
  "h-10 shrink-0 rounded-md border border-line-strong bg-surface px-3 font-medium whitespace-nowrap hover:bg-subtle disabled:opacity-50";

// The layout of the Roles and Members pages. On a computer the page fits the window: the title
// stays put and each box scrolls inside. On a phone the whole page scrolls.
// The page's outer element also needs data-own-scroll (see App.tsx).
export const fittedPage = "flex flex-col md:h-full";
export const pageTitle = "mb-4 flex shrink-0 items-center justify-between gap-4";
export const panel = "rounded-xl border border-line-strong bg-surface md:min-h-0 md:flex-col";
export const panelScroll = "relative md:min-h-0 md:flex-1 md:overflow-y-auto";

// Every small panel that opens from a button. It fades in, unless the device asks for less movement.
// Only opening is animated: colours must change at once when the theme does.
export const popup =
  "rounded-lg border border-line-strong bg-raised text-sm text-ink shadow-lg transition-[opacity,translate] duration-150 starting:opacity-0 motion-safe:starting:-translate-y-1 motion-reduce:transition-none";

export const mainButton =
  "shrink-0 rounded-md bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-hover disabled:opacity-50";
export const plainButton =
  "shrink-0 rounded-md border border-line-strong px-4 py-2 font-semibold hover:bg-subtle disabled:opacity-50";
// The name in a list row. Its invisible edge covers the whole row, so pressing anywhere opens it.
// The row needs "relative", and other buttons in it need "relative" too, to stay on top.
export const rowOpener = "max-w-full text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand-ink";
export const field = "mt-1 w-full min-w-0 rounded-md border border-line-strong bg-surface px-3 py-2";
