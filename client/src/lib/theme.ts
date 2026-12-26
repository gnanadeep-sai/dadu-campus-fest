import { useState, useSyncExternalStore } from "react";

type Theme = "light" | "dark";

const deviceDark = window.matchMedia("(prefers-color-scheme: dark)");

function watchDevice(onChange: () => void) {
  deviceDark.addEventListener("change", onChange);
  return () => deviceDark.removeEventListener("change", onChange);
}

// public/theme.js puts a saved choice on <html> before React starts.
function savedChoice(): Theme | undefined {
  const { theme } = document.documentElement.dataset;
  return theme === "light" || theme === "dark" ? theme : undefined;
}

export function useTheme() {
  const device: Theme = useSyncExternalStore(watchDevice, () => deviceDark.matches) ? "dark" : "light";
  const [choice, setChoice] = useState(savedChoice);
  const theme = choice ?? device;

  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    // Picking what the device already uses means following the device again.
    const nextChoice = next === device ? undefined : next;
    setChoice(nextChoice);
    if (nextChoice) document.documentElement.dataset.theme = nextChoice;
    else delete document.documentElement.dataset.theme;
    try {
      if (nextChoice) localStorage.setItem("theme", nextChoice);
      else localStorage.removeItem("theme");
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }

  return { theme, toggle };
}
