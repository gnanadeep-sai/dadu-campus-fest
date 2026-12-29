import { mainButton } from "./styles";

interface LoadingProps {
  what: string; // such as "the events"
  failed: boolean;
  onRetry: () => void;
  inPanel?: boolean; // a panel has no space of its own around the text
}

// In place of data that is not there yet, or that could not be loaded.
export function Loading({ what, failed, onRetry, inPanel }: LoadingProps) {
  const space = inPanel ? "p-4" : undefined;
  if (!failed) {
    return (
      <p role="status" className={space}>
        Loading…
      </p>
    );
  }
  return (
    <div role="alert" className={space}>
      <p>Could not load {what}.</p>
      <button type="button" onClick={() => onRetry()} className={`${mainButton} mt-3`}>
        Try again
      </button>
    </div>
  );
}
