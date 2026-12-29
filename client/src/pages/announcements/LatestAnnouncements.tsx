import type { CurrentUser } from "@fest/shared";
import { Box } from "../../components/Box";
import { useAnnouncements } from "../../lib/announcements";
import { formatDay, formatTime } from "../../lib/time";

// The newest ones, on top of the home page. Nothing at all while there are none, except for
// admins, who need the way to post one.
export function LatestAnnouncements({ user, shown = 2 }: { user: CurrentUser; shown?: number }) {
  const list = useAnnouncements().data ?? [];
  const canPost = user.permissions.canManageUsers;
  if (list.length === 0 && !canPost) return null;
  return (
    <div className="mb-4 shrink-0">
      <Box title="Announcements" empty={list.length === 0 && "Nothing has been announced yet."} link={{ to: "/announcements", label: canPost ? "Post or see all" : "All" }}>
        {list.slice(0, shown).map(({ id, title, text, from, at }) => (
          <li key={id} className="py-1.5">
            <p className="font-medium wrap-break-word">{title}</p>
            {text && <p className="line-clamp-3 whitespace-pre-line wrap-break-word">{text}</p>}
            <p className="text-xs text-ink-soft wrap-break-word">
              {from} · {formatDay(at)}, {formatTime(at)}
            </p>
          </li>
        ))}
      </Box>
    </div>
  );
}
