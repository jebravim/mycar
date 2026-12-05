import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaInstall } from "./pwa-install";
import { ThemeProvider } from "./theme-toggle";

export const metadata: Metadata = {
  title: "MyCar",
  applicationName: "MyCar",
  description: "Planeje manutenções, receba alertas e cuide do seu carro.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "MyCar", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  other: { "apple-mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#101411",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: `try{document.documentElement.dataset.theme=localStorage.getItem("mycar-theme")==="dark"?"dark":"light"}catch{}` }}/></head>
      <body><ThemeProvider>{children}<PwaInstall/></ThemeProvider></body>
    </html>
  );
}
