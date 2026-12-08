import { useEffect, useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemePreference = "system" | "light" | "dark";

type ThemeState = {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
};

/* Persisted under "cf-theme"; index.html reads the same key before first paint. */
export const useThemeStore = create<ThemeState>()(
  persist((set) => ({ preference: "dark", setPreference: (preference) => set({ preference }) }), {
    name: "cf-theme",
  }),
);

const darkQuery = "(prefers-color-scheme: dark)";

function subscribeSystem(onChange: () => void) {
  const list = window.matchMedia(darkQuery);
  list.addEventListener("change", onChange);
  return () => list.removeEventListener("change", onChange);
}

export function useResolvedTheme(): "light" | "dark" {
  const preference = useThemeStore((state) => state.preference);
  const systemDark = useSyncExternalStore(
    subscribeSystem,
    () => window.matchMedia(darkQuery).matches,
  );
  if (preference === "system") return systemDark ? "dark" : "light";
  return preference;
}

export function useApplyTheme() {
  const theme = useResolvedTheme();
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", getComputedStyle(document.body).backgroundColor);
  }, [theme]);
}
