"use client";

import { appErrorText } from "@/lib/app-errors";
import { useErrorLanguage } from "./use-error-language";

export function LocalizedError({ message }: { message: string }) {
  const language = useErrorLanguage();
  return <span lang={language}>{appErrorText(message, language)}</span>;
}
