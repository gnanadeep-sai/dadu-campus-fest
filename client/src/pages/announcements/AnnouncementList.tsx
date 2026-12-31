import type { Announcement } from "@fest/shared";
import { useConfirm } from "../../components/ConfirmDialog";
import { DeleteIcon } from "../../components/icons";
import { Loading } from "../../components/Loading";
import { Problem } from "../../components/Problem";
import { deleteButton, rowTexts } from "../../components/styles";
import { useAnnouncements, useRemoveAnnouncement } from "../../lib/announcements";
import { formatMoment } from "../../lib/time";

// Every announcement this person gets, or those of one event.
export function AnnouncementList({ eventId, empty }: { eventId?: string; empty: string }) {
  const { data, isError, refetch } = useAnnouncements(eventId);
  const remove = useRemoveAnnouncement();
  const confirm = useConfirm();

  async function askRemove({ id, title }: Announcement) {
    const question = { title: `Remove "${title}"?`, details: ["It disappears for everyone, also from their bell."], action: "Remove", danger: true };
    if (await confirm(question)) remove.mutate(id);
  }

  if (!data) {
    return <Loading what="the announcements" failed={isError} onRetry={refetch} inPanel />;
  }
  return (
    <>
      <Problem error={remove.error} />
      {data.length === 0 && <p className="p-4 text-ink-soft">{empty}</p>}
      <ul className="divide-y divide-line">
        {data.map((one) => (
          <li key={one.id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
            <div className={`${rowTexts} xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] xl:grid-rows-[auto_auto_1fr] xl:items-start`}>
              <h2 className="text-base font-semibold wrap-break-word xl:col-start-1">{one.title}</h2>
              {one.text && <p className="whitespace-pre-line wrap-break-word xl:col-start-2 xl:row-span-3 xl:row-start-1">{one.text}</p>}
              <p className="mt-1 text-xs text-ink-soft wrap-break-word xl:col-start-1">
                {one.from} · {formatMoment(one.at)}
              </p>
              {one.audience && (
                <p className="text-xs text-ink-soft wrap-break-word xl:col-start-1">To: {one.audience}</p>
              )}
            </div>
            {one.audience && (
              <button type="button" aria-label={`Remove ${one.title}`} disabled={remove.isPending} onClick={() => askRemove(one)} className={deleteButton}>
                <DeleteIcon />
              </button>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
