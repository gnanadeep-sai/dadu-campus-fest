import { type CurrentUser, LIMITS, MAX_CLUB_PHONES } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { Avatar } from "../components/Avatar";
import { PhoneFields } from "../components/PhoneFields";
import { mainButton, pageTitle, panel, plainButton } from "../components/styles";
import { TextBox } from "../components/TextBox";
import { useLogoutElsewhere, useUpdateProfile } from "../lib/auth";

export function ProfilePage({ user }: { user: CurrentUser }) {
  const [displayName, setDisplayName] = useState(user.displayName);
  const [phones, setPhones] = useState(user.phones);
  const update = useUpdateProfile();
  const canRename = user.permissions.canManageUsers;
  const hasPhones = user.permissions.canManageEvents;
  const typed = phones.map((phone) => phone.trim()).filter(Boolean);
  const unchanged = displayName.trim() === user.displayName && typed.join() === user.phones.join();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    update.mutate({ displayName: displayName.trim() === user.displayName ? undefined : displayName, phones: hasPhones ? phones : undefined }, {
      onSuccess: (saved) => {
        setDisplayName(saved.displayName);
        setPhones(saved.phones);
      },
    });
  }

  return (
    <section>
      <div className={pageTitle}>
        <h1 className="text-xl font-bold">Profile</h1>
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
          {canRename ? (
            <>
              <label htmlFor="display-name" className="font-medium">
                Display name
              </label>
              <p id="display-name-help" className="text-sm text-ink-soft">
                The name other people see.
              </p>
              <TextBox
                id="display-name"
                aria-describedby="display-name-help"
                value={displayName}
                onText={(text) => {
                  setDisplayName(text);
                  update.reset(); // the last result is about the old text
                }}
                limit={LIMITS.displayName}
                required
                autoComplete="nickname"
                look="mt-2 w-full rounded-md border border-line-strong bg-surface px-3 py-2"
              />
            </>
          ) : (
            <>
              <p className="font-medium">Display name</p>
              <p className="mt-1 wrap-break-word">{user.displayName}</p>
              <p className="mt-1 text-sm text-ink-soft">It cannot be changed. If it is wrong, ask an admin to correct it.</p>
            </>
          )}
          {hasPhones && (
            <div className="mt-4">
              <PhoneFields
                label="Contact number"
                hint="(shown on all your events)"
                most={MAX_CLUB_PHONES}
                phones={phones}
                onChange={(changed) => {
                  setPhones(changed);
                  update.reset();
                }}
              />
            </div>
          )}
          {(canRename || hasPhones) && (
            <div className="mt-3 flex items-center gap-3">
              <button
                type="submit"
                disabled={unchanged || update.isPending}
                className={mainButton}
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
          )}
        </form>
        <SignOutElsewhere />
      </div>
    </section>
  );
}

function SignOutElsewhere() {
  const signOut = useLogoutElsewhere();
  const count = signOut.data?.count;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
      <button type="button" disabled={signOut.isPending} onClick={() => signOut.mutate()} className={plainButton}>
        {signOut.isPending ? "Signing out…" : "Sign out on other devices"}
      </button>
      {count !== undefined && (
        <p role="status" className="text-sm text-ink-soft">
          {count === 0 ? "You are not signed in anywhere else" : `Signed out on ${count} other ${count === 1 ? "device" : "devices"}`}
        </p>
      )}
      {signOut.isError && (
        <p role="alert" className="text-sm text-danger-ink">
          {signOut.error.message}
        </p>
      )}
    </div>
  );
}
