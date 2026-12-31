import { ArrowIcon } from "./icons";
import { arrowButton } from "./styles";

interface PagerProps {
  page: number; // 1 is the first page
  pages: number;
  total: number;
  perPage: number;
  onPage: (page: number) => void;
}

// "1–50 of 312" and the two arrows, for every list that comes in pages.
export function Pager({ page, pages, total, perPage, onPage }: PagerProps) {
  const first = (page - 1) * perPage + 1;
  return (
    <nav aria-label="Pages" className="flex items-center gap-1 whitespace-nowrap text-ink-soft">
      <span className="mr-1 tabular-nums">
        {first.toLocaleString("en-IN")}–{Math.min(first + perPage - 1, total).toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
      </span>
      {pages > 1 && (
        <>
          <button type="button" aria-label="Previous page" title="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)} className={arrowButton}>
            <ArrowIcon direction="left" />
          </button>
          <button type="button" aria-label="Next page" title="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)} className={arrowButton}>
            <ArrowIcon direction="right" />
          </button>
        </>
      )}
    </nav>
  );
}
