import type { CurrentUser } from "@fest/shared";
import { useState } from "react";
import { MenuIcon } from "../../components/icons";
import { fittedPage, mainButton, pageTitle, panel, panelScroll } from "../../components/styles";
import { AnnouncementDialog } from "./AnnouncementDialog";
import { AnnouncementList } from "./AnnouncementList";

// Everyone can read their announcements here. Admins also post them for the whole fest; clubs post
// theirs on the page of their event.
export function AnnouncementsPage({ user }: { user: CurrentUser }) {
  const [adding, setAdding] = useState(false);
  return (
    <section data-own-scroll className={fittedPage}>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Announcements</h1>
        {user.permissions.canManageUsers && (
          <button type="button" onClick={() => setAdding(true)} className={mainButton}>
            <MenuIcon name="news" />
            New announcement
          </button>
        )}
      </div>
      <div className={`${panel} md:flex`}>
        <div className={panelScroll}>
          <AnnouncementList empty="Nothing has been announced yet." />
        </div>
      </div>
      {adding && <AnnouncementDialog onClose={() => setAdding(false)} />}
    </section>
  );
}
