"use client";

import * as React from "react";
import { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from "react";

type ThemeValue = "light" | "dark" | "system";
type ResolvedTheme = "light" | "dark";

type ThemeContextValue = {
  theme: ThemeValue;
  resolvedTheme: ResolvedTheme;
  systemTheme: ResolvedTheme;
  themes: ThemeValue[];
  setTheme: (theme: ThemeValue | ((prev: ThemeValue) => ThemeValue)) => void;
};

const STORAGE_KEY = "theme";
const MEDIA_QUERY = "(prefers-color-scheme: dark)";
const THEMES: ThemeValue[] = ["light", "dark", "system"];

const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) listener();
}

function readStoredTheme(): ThemeValue {
  if (typeof window === "undefined") return "system";
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    /* ignore storage errors */
  }
  return "system";
}

function readSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined") return "light";
  return window.matchMedia(MEDIA_QUERY).matches ? "dark" : "light";
}

function subscribeTheme(callback: () => void) {
  listeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) callback();
  };
  const mq = window.matchMedia(MEDIA_QUERY);
  const onMedia = () => callback();
  window.addEventListener("storage", onStorage);
  mq.addEventListener("change", onMedia);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
    mq.removeEventListener("change", onMedia);
  };
}

function applyThemeToDom(resolved: ResolvedTheme, disableTransition: boolean) {
  const root = document.documentElement;
  let cleanup: (() => void) | undefined;
  if (disableTransition) {
    const style = document.createElement("style");
    style.appendChild(
      document.createTextNode(
        "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}",
      ),
    );
    document.head.appendChild(style);
    cleanup = () => {
      window.getComputedStyle(document.body);
      setTimeout(() => style.remove(), 1);
    };
  }
  root.setAttribute("data-theme", resolved);
  root.style.colorScheme = resolved;
  cleanup?.();
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "system",
  resolvedTheme: "light",
  systemTheme: "light",
  themes: THEMES,
  setTheme: () => undefined,
});

export function useTheme() {
  return useContext(ThemeContext);
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(
    subscribeTheme,
    readStoredTheme,
    (): ThemeValue => "system",
  );
  const systemTheme = useSyncExternalStore(
    subscribeTheme,
    readSystemTheme,
    (): ResolvedTheme => "light",
  );

  const resolvedTheme: ResolvedTheme = theme === "system" ? systemTheme : theme;

  useEffect(() => {
    applyThemeToDom(resolvedTheme, false);
  }, [resolvedTheme]);

  const setTheme = useCallback(
    (next: ThemeValue | ((prev: ThemeValue) => ThemeValue)) => {
      const value = typeof next === "function" ? next(readStoredTheme()) : next;
      try {
        window.localStorage.setItem(STORAGE_KEY, value);
      } catch {
        /* ignore storage errors */
      }
      const resolved: ResolvedTheme = value === "system" ? readSystemTheme() : value;
      applyThemeToDom(resolved, true);
      notifyListeners();
    },
    [],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      resolvedTheme,
      systemTheme,
      themes: THEMES,
      setTheme,
    }),
    [theme, resolvedTheme, systemTheme, setTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
