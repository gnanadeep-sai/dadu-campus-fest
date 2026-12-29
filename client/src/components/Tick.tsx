import type { ReactNode } from "react";
import { mainButton, plainButton } from "./styles";

interface TickProps {
  label: ReactNode;
  strong?: boolean;
  ticked: boolean;
  partly?: boolean; // shows a dash: some of what it stands for is ticked
  autoFocus?: boolean;
  onToggle: () => void;
}

// One line of a filter menu.
export function Tick({ label, strong, ticked, partly = false, autoFocus, onToggle }: TickProps) {
  return (
    <label className={`flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-subtle ${strong ? "font-medium" : ""}`}>
      <input type="checkbox" autoFocus={autoFocus} checked={ticked} ref={dash(partly)} onChange={onToggle} className="size-4 shrink-0 accent-tick" />
      {label}
    </label>
  );
}

// Nothing changes until OK is pressed.
export function FilterButtons({ disabled, onCancel }: { disabled: boolean; onCancel: () => void }) {
  return (
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className={plainButton}>
        Cancel
      </button>
      <button type="submit" disabled={disabled} className={mainButton}>
        OK
      </button>
    </div>
  );
}

// HTML has no attribute for the dash, so it is set on the box itself.
export const dash = (partly: boolean) => (box: HTMLInputElement | null) => {
  if (box) box.indeterminate = partly;
};
