"use client";

import { useEffect, useState } from "react";
import { appErrorText } from "@/lib/app-errors";
import { useErrorLanguage } from "./use-error-language";

function applicationServerKey(value: string) {
  const encoded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
}

async function pushApi(method: string, body?: unknown) {
  const response = await fetch("/api/push", {
    method, headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store",
    signal: AbortSignal.timeout(8_000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "Não foi possível atualizar os avisos deste dispositivo.");
  return result;
}

export async function removeDevicePush() {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const deleted = await Promise.allSettled([
    pushApi("DELETE", { endpoint: subscription.endpoint }),
    subscription.unsubscribe(),
  ]);
  if (deleted.every(result => result.status === "rejected")) throw new Error("Não foi possível desativar os avisos.");
}

export function PushControls({ kind = "maintenance" }: { kind?: "maintenance" | "community" }) {
  const language = useErrorLanguage();
  const [setup, setSetup] = useState<{ registration: ServiceWorkerRegistration; key: Uint8Array<ArrayBuffer> } | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (ios && !standalone) {
      setMessage(appErrorText("No iPhone ou iPad, adicione o MyCar à Tela de Início e abra pelo ícone para ativar os avisos.", language));
      return;
    }
    if (!("PushManager" in window) || !("Notification" in window) || !("serviceWorker" in navigator)) {
      setMessage(appErrorText("Este navegador não oferece avisos com o app fechado.", language));
      return;
    }
    let cancelled = false;
    Promise.all([navigator.serviceWorker.ready, pushApi("GET")])
      .then(async ([registration, data]) => {
        const subscription = await registration.pushManager.getSubscription();
        const active = subscription && Notification.permission === "granted"
          ? (await pushApi("POST", { endpoint: subscription.endpoint, kind })).active === true : false;
        if (cancelled) return;
        setSetup({ registration, key: applicationServerKey(data.publicKey) });
        setActive(active);
      })
      .catch(error => { if (!cancelled) setMessage(appErrorText(error instanceof Error ? error.message : "Avisos indisponíveis.", language)); });
    return () => { cancelled = true; };
  }, [kind, language]);

  async function toggle() {
    if (!setup || busy) return;
    setMessage("");
    setBusy(true);
    try {
      const currentSubscription = await setup.registration.pushManager.getSubscription();
      if (active) {
        if (currentSubscription) await pushApi("PATCH", { endpoint: currentSubscription.endpoint, kind });
        setActive(false);
        setMessage("Avisos desativados neste dispositivo.");
      } else {
        const subscription = currentSubscription ?? await setup.registration.pushManager.subscribe({
          userVisibleOnly: true, applicationServerKey: setup.key,
        });
        await pushApi("PUT", { ...subscription.toJSON(), kind });
        setActive(true);
        setMessage("Avisos ativados neste dispositivo.");
      }
    } catch (error) {
      setMessage(appErrorText(Notification.permission === "denied"
        ? "Permita notificações nas configurações do navegador e tente novamente."
        : error instanceof Error ? error.message : "Não foi possível atualizar os avisos.", language));
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel push-settings">
    <div>
      <h3>Avisos com o app fechado</h3>
      <p>{kind === "community" ? "Receba avisos quando alguém responder às suas publicações." : "Receba lembretes de serviços e trocas de óleo neste dispositivo."}</p>
      <p role="status">{message || (active ? "Avisos ativados." : "")}</p>
    </div>
    <button type="button" className="dark-button" onClick={toggle} disabled={!setup || busy}>
      {busy ? "Aguarde…" : active ? "Desativar avisos" : "Ativar avisos"}
    </button>
  </section>;
}
