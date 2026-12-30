import type { Metadata } from "next";
import React, { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { CDragonProvider } from "@/components/providers/CDragonProvider";
import { Navbar } from "@/components/layout/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "K-Tactics — Tier List, Estatísticas & Tabuleiro Interativo",
  description:
    "K-Tactics: Tier list de Teamfight Tactics, estatísticas reais da Riot API e tabuleiro hexagonal interativo.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#0A0A10] text-[#F4F4F8]">
        <CDragonProvider>
          <Suspense
            fallback={
              <div className="h-16 border-b border-white/[0.08] bg-[#0A0A10]" />
            }
          >
            <Navbar />
          </Suspense>
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
            {children}
          </main>
        </CDragonProvider>
      </body>
    </html>
  );
}
