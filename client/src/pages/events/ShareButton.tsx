import { useState } from "react";
import { MenuIcon } from "../../components/icons";
import { plainButton } from "../../components/styles";

// Gives out the address of the event's public page. A phone opens its own share menu, a computer
// copies the link.
export function ShareButton({ event: { id, name }, className = plainButton }: { event: { id: string; name: string }; className?: string }) {
  const [state, setState] = useState<"copied" | "failed" | null>(null);
  const link = `${window.location.origin}/e/${id}`;

  async function share() {
    if ("share" in navigator && window.matchMedia("(pointer: coarse)").matches) {
      // Closing the menu without choosing anything also counts as an error, and needs no message.
      await navigator.share({ title: name, url: link }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
      setTimeout(() => setState(null), 2_000);
    } catch {
      setState("failed");
    }
  }

  if (state === "failed") return <p className="self-center text-sm wrap-anywhere select-all">{link}</p>;
  return (
    <button type="button" onClick={share} className={className}>
      <MenuIcon name="share" />
      <span role="status">{state === "copied" ? "Link copied" : "Share"}</span>
    </button>
  );
}
