import type { Announcement } from "@fest/shared";
import { useConfirm } from "../../components/ConfirmDialog";
import { DeleteIcon } from "../../components/icons";
import { deleteButton, mainButton } from "../../components/styles";
import { useAnnouncements, useRemoveAnnouncement } from "../../lib/announcements";
import { formatDay, formatTime } from "../../lib/time";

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
    return isError ? (
      <div role="alert" className="p-4">
        <p>Could not load the announcements.</p>
        <button type="button" onClick={() => refetch()} className={`${mainButton} mt-3`}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="p-4">
        Loading…
      </p>
    );
  }
  return (
    <>
      {remove.isError && (
        <p role="alert" className="border-b border-line bg-danger-tint px-4 py-3 text-sm text-danger-ink">
          {remove.error.message}
        </p>
      )}
      {data.length === 0 && <p className="p-4 text-ink-soft">{empty}</p>}
      <ul className="divide-y divide-line">
        {data.map((one) => (
          <li key={one.id} className="flex items-start justify-between gap-4 px-4 py-3 text-sm">
            <div className="min-w-0">
              <h2 className="text-base font-semibold wrap-break-word">{one.title}</h2>
              {one.text && <p className="whitespace-pre-line wrap-break-word">{one.text}</p>}
              <p className="mt-1 text-xs text-ink-soft wrap-break-word">
                {one.from} · {formatDay(one.at)}, {formatTime(one.at)}
              </p>
              {one.audience && (
                <p className="text-xs text-ink-soft wrap-break-word">
                  To: {one.audience}
                  {!one.rings && " · Not in the bell"}
                </p>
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
