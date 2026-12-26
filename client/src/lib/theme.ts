import { useSyncExternalStore } from "react";

export type ThemeChoice = "light" | "dark" | "system";

const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");

// The choice lives on <html>, where index.css reads it. public/theme.js puts a saved
// choice there before React starts. Nothing there means "system": follow the device.
function readChoice(): ThemeChoice {
  const { theme } = document.documentElement.dataset;
  return theme === "light" || theme === "dark" ? theme : "system";
}

// Every component using the theme, so that all of them update together.
const watchers = new Set<() => void>();

function watch(onChange: () => void) {
  watchers.add(onChange);
  deviceDark.addEventListener("change", onChange);
  return () => {
    watchers.delete(onChange);
    deviceDark.removeEventListener("change", onChange);
  };
}

function setChoice(choice: ThemeChoice) {
  if (choice === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  try {
    if (choice === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", choice);
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
  for (const update of watchers) update();
}

// choice is what the person picked; theme is what they see right now.
export function useTheme() {
  const choice = useSyncExternalStore(watch, readChoice);
  const device = useSyncExternalStore(watch, () => deviceDark.matches) ? "dark" : "light";
  return { choice, theme: choice === "system" ? device : choice, setChoice };
}
