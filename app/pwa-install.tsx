"use client";

import { useEffect, useState } from "react";
import { myCarIcons } from "@/lib/mycar-icons";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function PwaInstall() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [isIOS, setIsIOS] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => undefined);
    }

    const installed = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setStandalone(installed);
    setIsIOS(ios);
    setDismissed(localStorage.getItem("mycar-install-dismissed") === "1");

    const beforeInstall = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const installedHandler = () => { setStandalone(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", beforeInstall);
    window.addEventListener("appinstalled", installedHandler);
    return () => {
      window.removeEventListener("beforeinstallprompt", beforeInstall);
      window.removeEventListener("appinstalled", installedHandler);
    };
  }, []);

  if (standalone || dismissed || (!isIOS && !prompt)) return null;

  async function install() {
    if (!prompt) return;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === "accepted") setStandalone(true);
    setPrompt(null);
  }

  function dismiss() {
    localStorage.setItem("mycar-install-dismissed", "1");
    setDismissed(true);
  }

  return (
    <aside className="install-card" aria-label="Instalar MyCar">
      <img src={myCarIcons.small} alt="" width="48" height="48"/>
      <div>
        <strong>Instale o MyCar</strong>
        <p>{isIOS ? "No iPhone: toque em Compartilhar e depois em “Adicionar à Tela de Início”." : "Use como um aplicativo no seu celular, com acesso rápido pela tela inicial."}</p>
      </div>
      {!isIOS && <button className="primary-button" onClick={install}>Instalar</button>}
      <button className="install-close" onClick={dismiss} aria-label="Fechar sugestão de instalação">×</button>
    </aside>
  );
}
