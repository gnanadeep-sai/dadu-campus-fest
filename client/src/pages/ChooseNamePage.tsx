import { type CurrentUser, displayNameSchema, isStallOnly, LIMITS } from "@fest/shared";
import { type FormEvent, useState } from "react";
import { useConfirm } from "../components/ConfirmDialog";
import { field, mainButton, panel, plainButton } from "../components/styles";
import { TextBox } from "../components/TextBox";
import { useChooseName, useLogout } from "../lib/auth";

// A club's or stall's name matters to others, so remind them not to type their own.
function adviceFor({ permissions }: CurrentUser) {
  if (permissions.canManageEvents) return "It is shown on all your events, so use your club's name.";
  if (isStallOnly(permissions)) return "Buyers see it when they pay, so use your stall's name.";
  return "It is the name other people see, for example at an event's entrance.";
}

// The first thing people see after their first sign-in. Nothing else opens until they have a name.
export function ChooseNamePage({ user }: { user: CurrentUser }) {
  const [displayName, setDisplayName] = useState("");
  const [problem, setProblem] = useState<string>();
  const choose = useChooseName();
  const logout = useLogout();
  const confirm = useConfirm();

  async function handleSubmit(event: FormEvent) {
    event.preventDefault(); // stop the browser from reloading the page
    const name = displayNameSchema.safeParse(displayName);
    if (!name.success) return setProblem(name.error.issues[0]?.message);
    const question = {
      title: `Use "${name.data}" as your name?`,
      details: ["Check the spelling. You cannot change it later."],
      action: "Use this name",
      dismiss: "Go back",
    };
    if (await confirm(question)) choose.mutate(name.data);
  }

  return (
    <section className={`${panel} mx-auto max-w-md p-5`}>
      <h1 className="text-xl font-bold">Choose your display name</h1>
      <p className="mt-2 text-sm text-ink-soft">{adviceFor(user)}</p>
      <form onSubmit={handleSubmit} className="mt-4">
        <label className="block text-sm font-medium">
          Display name
          <TextBox
            value={displayName}
            onText={(text) => {
              setDisplayName(text);
              // The last problem was about the old text.
              setProblem(undefined);
              choose.reset();
            }}
            limit={LIMITS.displayName}
            required
            autoFocus
            autoComplete="off"
            look={`${field} text-base font-normal`}
          />
        </label>
        <p className="mt-2 text-sm font-medium">Only letters and spaces. You can choose it only once.</p>
        {(problem || choose.isError) && (
          <p role="alert" className="mt-2 text-sm text-danger-ink">
            {problem ?? choose.error?.message}
          </p>
        )}
        <button type="submit" disabled={!displayName.trim() || choose.isPending} className={`${mainButton} mt-4 w-full`}>
          {choose.isPending ? "Saving…" : "Continue"}
        </button>
      </form>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-line pt-4 text-sm">
        <p className="min-w-0 text-ink-soft">
          Signed in as <span className="wrap-anywhere text-ink">{user.email}</span>
        </p>
        <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending} className={plainButton}>
          Log out
        </button>
      </div>
      {logout.isError && (
        <p role="alert" className="mt-2 text-sm text-danger-ink">
          Could not log out. Please try again.
        </p>
      )}
    </section>
  );
}
