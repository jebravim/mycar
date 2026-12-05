"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

const ThemeContext = createContext({ dark: false, toggleTheme: () => {} });

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === "dark");
    function syncTheme(event: StorageEvent) {
      if (event.key !== "mycar-theme" && event.key !== null) return;
      document.documentElement.dataset.theme = event.newValue === "dark" ? "dark" : "light";
      setDark(event.newValue === "dark");
    }
    window.addEventListener("storage", syncTheme);
    return () => window.removeEventListener("storage", syncTheme);
  }, []);

  function toggleTheme() {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    setDark(!dark);
    try { localStorage.setItem("mycar-theme", theme); } catch { /* Keep the current theme while the page is open. */ }
  }

  return <ThemeContext.Provider value={{ dark, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function ThemeToggle() {
  const { dark, toggleTheme } = useContext(ThemeContext);
  return <button type="button" className="settings-theme-toggle" role="switch" aria-checked={dark} onClick={toggleTheme}>
    <span>Modo escuro</span>
    <span className="settings-switch-track" aria-hidden="true"/>
  </button>;
}
