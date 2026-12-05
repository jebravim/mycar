import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Meu Carro em Dia",
  description: "Planeje manutenções e organize peças e fotos do seu carro.",
  manifest: "/manifest.webmanifest",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
