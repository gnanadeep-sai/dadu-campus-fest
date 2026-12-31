// Shared by every round symbol button, so they all look the same.
const symbolButton =
  "flex size-9 shrink-0 items-center justify-center rounded-full text-ink-faint disabled:opacity-40";

export const arrowButton = `${symbolButton} enabled:hover:bg-chosen enabled:hover:text-ink`;
export const deleteButton = `${symbolButton} enabled:hover:bg-danger-tint enabled:hover:text-danger-ink`;

// Controls that sit side by side in a toolbar have the same height.
export const toolbarSearch = "h-10 w-full min-w-0 rounded-md border border-line-strong bg-surface px-3";
export const toolbarButton =
  "h-10 shrink-0 rounded-md border border-line-strong bg-surface px-3 font-medium whitespace-nowrap hover:bg-subtle disabled:opacity-50";

// The layout of pages with lists. On a computer the page fits the window: the title
// stays put and each box scrolls inside. On a phone the whole page scrolls.
// The page's outer element also needs data-own-scroll (see App.tsx).
export const fittedPage = "flex flex-col md:h-full";
// One line of the sidebar: beside the icon where it is wide, below it where it is narrow.
export const sidebarRow =
  "max-xl:text-center max-xl:leading-tight flex w-full shrink-0 items-center rounded-md py-2 font-medium -outline-offset-2 max-xl:flex-col max-xl:gap-0.5 max-xl:text-xs xl:gap-2.5 xl:px-2.5 xl:text-sm";
// Where the menus at the bottom of the sidebar open: just right of it (its width plus a gap).
export const besideSidebar = "fixed bottom-3 left-22 xl:left-54";

// The title, the tabs of the page and its buttons. On a computer they share one line, because the
// list below scrolls inside itself and needs the height. Always as high as a tab, so nothing jumps
// from page to page. What does not fit goes below.
export const pageTitle = "mb-3 flex min-h-[2.8125rem] shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm lg:gap-x-5 xl:gap-x-8";
// Up to the list this page came from
export const backLink = "-mt-1 mb-1 -ml-1 flex w-fit items-center gap-1 py-1 text-sm font-medium text-brand-ink hover:underline";
export const panel = "rounded-xl border border-line-strong bg-surface md:min-h-0 md:flex-col";
export const panelScroll = "relative md:min-h-0 md:flex-1 md:overflow-y-auto md:first:rounded-t-xl md:last:rounded-b-xl";

// Every small panel that opens from a button. It fades in, unless the device asks for less movement.
// Only opening is animated: colours must change at once when the theme does.
export const popup =
  "rounded-lg border border-line-strong bg-raised text-sm text-ink shadow-lg transition-[opacity,translate] duration-150 starting:opacity-0 motion-safe:starting:-translate-y-1 motion-reduce:transition-none";

export const mainButton =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-hover disabled:opacity-50";
export const dangerButton =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-transparent bg-danger px-4 py-2 font-semibold text-white hover:bg-danger-hover disabled:opacity-50";
export const plainButton =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md border border-line-strong px-4 py-2 font-semibold hover:bg-subtle disabled:opacity-50";
// The name in a list row. Its invisible edge covers the whole row, so pressing anywhere opens it.
// The row needs "relative", and other buttons in it need "relative" too, to stay on top.
export const rowOpener = "max-w-full text-left active:shadow-none after:absolute after:inset-0 after:rounded-md active:after:bg-pressed/50 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand-ink";
// The texts of a list row. On a computer they stand beside each other, so more rows fit on the
// screen. Give the number or size of the columns with it, such as "xl:grid-cols-3".
export const rowTexts = "min-w-0 xl:grid xl:flex-1 xl:items-center xl:gap-x-6";
export const field = "mt-1 w-full min-w-0 rounded-md border border-line-strong bg-surface px-3 py-2";
