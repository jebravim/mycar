"use client";

import { useEffect, useState } from "react";

export function ThemeToggle() {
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

  return <button type="button" className="theme-toggle" aria-label="Modo escuro" aria-pressed={dark}
    title={dark ? "Ativar modo claro" : "Ativar modo escuro"} onClick={toggleTheme}>
    <span aria-hidden="true">{dark ? "☀" : "☾"}</span>
  </button>;
}
