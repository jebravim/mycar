import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MyCar",
    short_name: "MyCar",
    description: "Planeje manutenções, receba alertas e cuide do seu carro.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f3f5f2",
    theme_color: "#101411",
    lang: "pt-BR",
    categories: ["automotive", "utilities", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Abrir minha garagem", short_name: "Garagem", url: "/dashboard?view=garagem", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
