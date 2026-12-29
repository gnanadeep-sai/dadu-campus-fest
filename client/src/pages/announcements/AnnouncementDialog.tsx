import { LIMITS } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Dialog } from "../../components/Dialog";
import { mainButton, plainButton } from "../../components/styles";
import { TextBox } from "../../components/TextBox";
import { usePostAnnouncement } from "../../lib/announcements";
import { useRoles } from "../../lib/roles";

// With an event it goes to the people of that event, otherwise to the fest.
export function AnnouncementDialog({ event, onClose }: { event?: { id: string; name: string }; onClose: () => void }) {
  return (
    <Dialog title="New announcement" onClose={onClose}>
      {(close, cancel) => <AnnouncementForm event={event} close={close} cancel={cancel} />}
    </Dialog>
  );
}

function AnnouncementForm({ event, close, cancel }: { event?: { id: string; name: string } | undefined; close: () => void; cancel: () => void }) {
  const post = usePostAnnouncement();
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [rings, setRings] = useState(true);
  const [toRoles, setToRoles] = useState(false);
  const [roleIds, setRoleIds] = useState<string[]>([]);

  function handleSubmit(submit: FormEvent) {
    submit.preventDefault();
    post.mutate({ eventId: event?.id ?? null, roleIds: toRoles ? roleIds : [], title, text, rings }, { onSuccess: close });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-sm">
      <label className="block font-medium">
        Title
        <TextBox value={title} limit={LIMITS.announcementTitle} onText={setTitle} required autoFocus />
      </label>
      <label className="block font-medium">
        Message (optional)
        <TextBox value={text} limit={LIMITS.announcementText} onText={setText} lines={4} />
      </label>
      {event ? (
        <p>
          <span className="font-medium">Goes to:</span> everyone with a pass for {event.name}, and its helpers
        </p>
      ) : (
        <fieldset>
          <legend className="mb-1 font-medium">Goes to</legend>
          <label className="flex items-center gap-2 py-1">
            <input type="radio" name="audience" checked={!toRoles} onChange={() => setToRoles(false)} className="size-4 accent-tick" />
            Everyone
          </label>
          <label className="flex items-center gap-2 py-1">
            <input type="radio" name="audience" checked={toRoles} onChange={() => setToRoles(true)} className="size-4 accent-tick" />
            Only some roles
          </label>
          {toRoles && <RoleTicks chosen={roleIds} onChange={setRoleIds} />}
        </fieldset>
      )}
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={rings} onChange={(change) => setRings(change.target.checked)} className="mt-0.5 size-4 shrink-0 accent-tick" />
        <span>
          <span className="font-medium">Also show it in the bell</span>
          <span className="block text-ink-soft">Without this it is only on the home page and the Announcements page.</span>
        </span>
      </label>
      {post.isError && (
        <p role="alert" className="text-danger-ink">
          {post.error.message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={cancel} className={plainButton}>
          Cancel
        </button>
        <button type="submit" disabled={post.isPending || !title.trim() || (toRoles && roleIds.length === 0)} className={mainButton}>
          {post.isPending ? "Posting…" : "Post"}
        </button>
      </div>
    </form>
  );
}

function RoleTicks({ chosen, onChange }: { chosen: string[]; onChange: (roleIds: string[]) => void }) {
  const roles = useRoles();
  if (!roles.data) return <p className="pl-6 text-ink-soft">{roles.isError ? "Could not load the roles." : "Loading…"}</p>;
  return (
    <div className="grid grid-cols-2 gap-x-4 pl-6">
      {roles.data.map(({ id, name }) => (
        <label key={id} className="flex min-w-0 items-center gap-2 py-1">
          <input
            type="checkbox"
            checked={chosen.includes(id)}
            onChange={(change) => onChange(change.target.checked ? [...chosen, id] : chosen.filter((other) => other !== id))}
            className="size-4 shrink-0 accent-tick"
          />
          <span className="truncate">{name}</span>
        </label>
      ))}
    </div>
  );
}
