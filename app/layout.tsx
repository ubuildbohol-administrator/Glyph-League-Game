import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Glyph · Arcane Survival",
  description: "Type to cast spells. Defeat three guardians and climb the daily leaderboard.",
  icons: { icon: "/favicon.svg" }
};

export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en">
    <head><link rel="stylesheet" href="/styles/game.css" /></head>
    <body>{children}</body>
  </html>
}
