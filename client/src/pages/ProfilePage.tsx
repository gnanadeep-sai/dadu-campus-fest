import { type CurrentUser, DISPLAY_NAME_MAX } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Avatar } from "../components/Avatar";
import { pageTitle, panel } from "../components/styles";
import { useUpdateProfile } from "../lib/auth";

export function ProfilePage({ user }: { user: CurrentUser }) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const update = useUpdateProfile();
  const unchanged = displayName.trim() === user.displayName;

  function handleSubmit(event: FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page
    update.mutate({ displayName }, { onSuccess: (saved) => setDisplayName(saved.displayName) });
  }

  return (
    <section>
      <div className={pageTitle}>
        <h1 className="text-xl font-semibold">Profile</h1>
      </div>
      <div className={`${panel} max-w-xl p-4`}>
        <div className="flex items-center gap-3 text-sm">
          <Avatar displayName={user.displayName} pictureUrl={user.pictureUrl} />
          <div className="min-w-0">
            <p className="wrap-anywhere">{user.email}</p>
            <p className="text-ink-soft">Role: {user.role}</p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 border-t border-line pt-4">
          <label htmlFor="display-name" className="font-medium">
            Display name
          </label>
          <p id="display-name-help" className="text-sm text-ink-soft">
            The name other people see.
          </p>
          <input
            id="display-name"
            aria-describedby="display-name-help"
            value={displayName}
            onChange={(event) => {
              setDisplayName(event.target.value);
              update.reset(); // the last result is about the old text
            }}
            maxLength={DISPLAY_NAME_MAX}
            required
            autoComplete="nickname"
            className="mt-2 w-full rounded-md border border-line-strong bg-surface px-3 py-2"
          />
          <div className="mt-3 flex items-center gap-3">
            <button
              type="submit"
              disabled={unchanged || update.isPending}
              className="rounded-md bg-brand px-4 py-2 font-medium text-white hover:bg-brand-hover disabled:opacity-50"
            >
              {update.isPending ? "Saving…" : "Save"}
            </button>
            {update.isSuccess && (
              <p role="status" className="text-sm text-ink-soft">
                Saved
              </p>
            )}
            {update.isError && (
              <p role="alert" className="text-sm text-danger-ink">
                {update.error.message}
              </p>
            )}
          </div>
        </form>
      </div>
    </section>
  );
}
