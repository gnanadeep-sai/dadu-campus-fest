import { useRef, useState } from "react";

// Which page of a long list is open. Put top on the box around the list and rows on the part that
// scrolls, so that a new page is always read from its first line.
export function usePages() {
  const [page, setPage] = useState(1);
  const top = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);

  function openPage(next: number) {
    setPage(next);
    rows.current?.scrollTo(0, 0);
    top.current?.scrollIntoView({ block: "start" }); // on a phone the whole page scrolls, not the rows
  }
  return { page, openPage, top, rows };
}
