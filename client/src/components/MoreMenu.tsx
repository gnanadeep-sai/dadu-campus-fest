import { Popover } from "./Popover";
import { plainButton } from "./styles";

interface Item {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}

// Actions that are rare or cannot be undone, kept away from the ones people press all day.
export function MoreMenu({ items, className = "" }: { items: Item[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <Popover label="More actions" trigger="More" triggerClass={plainButton} wrapperClass={`relative ${className}`} panelClass="right-0" width="w-52">
      {(close) => (
        <ul className="-m-1.5">
          {items.map(({ label, onPress, disabled, danger }) => (
            <li key={label}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => {
                  close();
                  onPress();
                }}
                className={`w-full rounded-md px-2.5 py-2 text-left font-medium disabled:opacity-50 ${danger ? "text-danger-ink enabled:hover:bg-danger-tint" : "enabled:hover:bg-subtle"}`}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  );
}
