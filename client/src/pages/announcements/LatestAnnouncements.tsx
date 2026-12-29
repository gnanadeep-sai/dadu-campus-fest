import { Box } from "../../components/Box";
import { useAnnouncements } from "../../lib/announcements";
import { formatDay, formatTime } from "../../lib/time";

// The newest ones, on the home pages. Nothing at all while there are none.
export function LatestAnnouncements({ shown = 2, className = "mb-4" }: { shown?: number; className?: string }) {
  const list = useAnnouncements().data ?? [];
  if (list.length === 0) return null;
  return (
    <div className={`min-w-0 shrink-0 ${className}`}>
      <Box title="Announcements" empty={false} link={{ to: "/announcements", label: "All" }}>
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
