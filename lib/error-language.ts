export type ErrorLanguage = "pt-BR" | "en" | "es";

export function pickErrorLanguage(preferences: readonly string[]): ErrorLanguage {
  for (const preference of preferences) {
    switch (preference.trim().toLowerCase().split(/[-_]/, 1)[0]) {
      case "pt": return "pt-BR";
      case "en": return "en";
      case "es": return "es";
    }
  }
  return "pt-BR";
}
