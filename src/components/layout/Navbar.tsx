"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Layers, RefreshCw, Shield, Sparkles, Swords } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";

const NAV_ITEMS = [
  { href: "/", label: "Comps", icon: Layers },
  { href: "/champions", label: "Campeões", icon: Swords },
  { href: "/items", label: "Itens", icon: Shield },
  { href: "/sync", label: "Sync", icon: RefreshCw },
];

export function Navbar() {
  const pathname = usePathname();
  const { data } = useCDragon();

  return (
    <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#090B10]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-slate-950 shadow-lg shadow-amber-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-50">
                TFT<span className="text-amber-400">Meta</span>
              </span>
              <span className="hidden sm:inline-block ml-2 rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {data ? `Set ${data.setNumber}` : "Carregando Set..."}
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex items-center gap-1 sm:gap-2">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
