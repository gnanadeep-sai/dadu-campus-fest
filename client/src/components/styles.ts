// Shared by every round symbol button, so they all look the same.
const symbolButton =
  "flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 disabled:opacity-40";

export const arrowButton = `${symbolButton} enabled:hover:bg-slate-200 enabled:hover:text-slate-900`;
export const deleteButton = `${symbolButton} enabled:hover:bg-red-50 enabled:hover:text-red-700`;

// Controls that sit side by side in a toolbar have the same height.
export const toolbarSearch = "h-10 w-full min-w-0 rounded-md border border-slate-300 bg-white px-3";
export const toolbarButton =
  "h-10 shrink-0 rounded-md border border-slate-300 bg-white px-3 font-medium whitespace-nowrap hover:bg-slate-100 disabled:opacity-50";
