"use client";

import { useSyncExternalStore } from "react";
import { pickErrorLanguage, type ErrorLanguage } from "@/lib/error-language";

function subscribe(listener: () => void) {
  window.addEventListener("languagechange", listener);
  return () => window.removeEventListener("languagechange", listener);
}

function browserLanguage() {
  return pickErrorLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

function serverLanguage(): ErrorLanguage {
  return "pt-BR";
}

export function useErrorLanguage() {
  return useSyncExternalStore(subscribe, browserLanguage, serverLanguage);
}
