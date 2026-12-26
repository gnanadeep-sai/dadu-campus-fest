import { type Member, type MemberList as MemberPage, MEMBERS_PER_PAGE } from "@fest/shared";
import type { UseQueryResult } from "@tanstack/react-query";
import { type ReactNode, useRef } from "react";
import { ArrowIcon } from "../../components/icons";
import { arrowButton, panelScroll } from "../../components/styles";

interface MemberListProps {
  list: UseQueryResult<MemberPage>;
  toolbar: ReactNode;
  acting?: boolean; // the toolbar is showing actions for ticked people, which need more room
  emptyText: string;
  onPage: (page: number) => void;
  children: (member: Member) => ReactNode; // draws one row
}

// A list of people: a toolbar, the rows and the page arrows. Goes inside a panel.
// On a computer only the rows scroll, so the toolbar always stays in view.
// Used by the Members page and by Manage Members, so the two always look the same.
export function MemberList({ list, toolbar, acting = false, emptyText, onPage, children }: MemberListProps) {
  const top = useRef<HTMLDivElement>(null);
  const rows = useRef<HTMLDivElement>(null);

  const pager = (place: "top" | "bottom") => list.data && list.data.total > 0 && (
    <Pager
      place={place}
      list={list.data}
      onPage={(page) => {
        onPage(page);
        // Read a new page from its first person. On a phone the whole page scrolls, not the rows.
        rows.current?.scrollTo(0, 0);
        top.current?.scrollIntoView({ block: "start" });
      }}
    />
  );

  return (
    // scroll-mt leaves the page title in view above the list
    <div ref={top} className="scroll-mt-32 md:flex md:min-h-72 md:flex-1 md:flex-col">
      <div className="sticky top-0 z-10 flex items-center gap-2 rounded-t-xl border-b border-line-strong bg-surface px-3 py-2.5 text-sm sm:gap-3 sm:px-4">
        {toolbar}
        <div className={acting ? "hidden sm:block" : ""}>{pager("top")}</div>
      </div>
      <div ref={rows} className={panelScroll}>
        {list.isPending ? (
          <p role="status" className="p-4">
            Loading members…
          </p>
        ) : list.isError ? (
          <p role="alert" className="p-4 text-danger-ink">
            {list.error.message}
          </p>
        ) : list.data.total === 0 ? (
          <p className="p-4 text-ink-soft">{emptyText}</p>
        ) : (
          <ul className="divide-y divide-line">{list.data.members.map(children)}</ul>
        )}
      </div>
      {list.data && list.data.pages > 1 && (
        // On a computer the arrows in the toolbar never scroll away, so these are only for phones.
        <div className="flex justify-end border-t border-line-strong px-3 py-1.5 text-sm sm:px-4 md:hidden">
          {pager("bottom")}
        </div>
      )}
    </div>
  );
}

interface PagerProps {
  list: MemberPage;
  place: "top" | "bottom";
  onPage: (page: number) => void;
}

function Pager({ list, place, onPage }: PagerProps) {
  const first = (list.page - 1) * MEMBERS_PER_PAGE + 1;
  return (
    <nav aria-label="Pages" className="flex items-center gap-1 whitespace-nowrap text-ink-soft">
      {/* No room for this in the toolbar on a phone; the arrows below the list still show it */}
      <span className={place === "top" ? "mr-1 hidden sm:inline" : "mr-1"}>
        {first}–{first + list.members.length - 1} of {list.total}
      </span>
      {list.pages > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous page"
            title="Previous page"
            disabled={list.page <= 1}
            onClick={() => onPage(list.page - 1)}
            className={arrowButton}
          >
            <ArrowIcon direction="left" />
          </button>
          <button
            type="button"
            aria-label="Next page"
            title="Next page"
            disabled={list.page >= list.pages}
            onClick={() => onPage(list.page + 1)}
            className={arrowButton}
          >
            <ArrowIcon direction="right" />
          </button>
        </>
      )}
    </nav>
  );
}
