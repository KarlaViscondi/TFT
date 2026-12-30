"use client";

import React, { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Compass,
  Crown,
  Globe,
  Layers,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  TrendingUp,
  Zap,
} from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { PLATFORMS } from "@/lib/riot/regions";

const PRIMARY_NAV = [
  { href: "/", label: "Comps", icon: Layers, match: (p: string) => p === "/" },
  {
    href: "/stats/augments",
    label: "Estatísticas",
    icon: BarChart3,
    match: (p: string) =>
      p.startsWith("/stats") || p.startsWith("/champions") || p.startsWith("/items"),
  },
  {
    href: "/sync",
    label: "Sync",
    icon: RefreshCw,
    match: (p: string) => p.startsWith("/sync"),
  },
];

const STATS_SUB_NAV = [
  { href: "/stats/augments", label: "Aprimoramentos", icon: Sparkles },
  { href: "/stats/units", label: "Unidades", icon: Swords },
  { href: "/stats/traits", label: "Sinergias", icon: Zap },
  { href: "/stats/items", label: "Itens", icon: Shield },
  { href: "/stats/explorer", label: "Explorador", icon: Compass },
  { href: "/stats/trends", label: "Tendências", icon: TrendingUp },
  { href: "/stats/tacticians", label: "Estrategistas", icon: Crown },
];

function KTacticsLogo() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-[0_0_10px_rgba(139,92,246,0.35)]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id="kt-hex-grad"
          x1="4"
          y1="2"
          x2="32"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#C4B5FD" />
        </linearGradient>
      </defs>
      <path
        d="M18 2.5L31.4 10.25V25.75L18 33.5L4.6 25.75V10.25L18 2.5Z"
        fill="#131420"
        stroke="url(#kt-hex-grad)"
        strokeWidth="2.2"
      />
      <path
        d="M13 11V25M13 18.2L22.5 11M16.6 15.6L23 25"
        stroke="url(#kt-hex-grad)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const {
    data,
    selectedPlatform,
    setSelectedPlatform,
    selectedPatch,
    setSelectedPatch,
    availablePatches,
  } = useCDragon();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const inStats =
    pathname.startsWith("/stats") ||
    pathname.startsWith("/champions") ||
    pathname.startsWith("/items");

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0A0A10]/95 backdrop-blur-md">
      {/* Nível 1: Barra Principal */}
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 group">
            <KTacticsLogo />
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tracking-tight text-[#F4F4F8]">
                K-<span className="text-[#A78BFA]">Tactics</span>
              </span>
              <span className="hidden sm:inline-block rounded-full border border-white/[0.08] bg-[#131420] px-2.5 py-0.5 text-[11px] font-medium text-[#9CA3AF]">
                {mounted && data ? `Set ${data.setNumber}` : "Carregando Set..."}
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex items-center gap-1 sm:gap-2">
          {PRIMARY_NAV.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-label={item.label}
                className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-all sm:px-3 ${
                  active
                    ? "border border-[#8B5CF6]/45 bg-[#8B5CF6]/15 text-[#C4B5FD] shadow-sm shadow-[#8B5CF6]/15"
                    : "border border-transparent text-[#9CA3AF] hover:bg-[#191B2B] hover:text-[#F4F4F8]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Nível 2: Sub-barra de Estatísticas (estilo MetaTFT) */}
      {inStats && (
        <div className="border-t border-white/[0.06] bg-[#0D0E17]/95">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 overflow-x-auto px-4 sm:px-6">
            <nav className="flex items-center gap-1 sm:gap-2">
              {STATS_SUB_NAV.map((sub) => {
                const active = pathname === sub.href;
                const Icon = sub.icon;
                return (
                  <Link
                    key={sub.href}
                    href={sub.href}
                    className={`relative flex shrink-0 items-center gap-1.5 px-3 py-2.5 text-xs font-semibold transition-colors ${
                      active
                        ? "text-[#C4B5FD]"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{sub.label}</span>
                    {active && (
                      <span className="absolute bottom-0 left-2 right-2 h-[2px] rounded-full bg-[#8B5CF6]" />
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Seletores globais de Região e Patch para todas as sub-abas de Estatísticas */}
            <div className="flex shrink-0 items-center gap-2 py-1.5">
              <div className="flex items-center gap-1.5">
                <Globe className="h-3.5 w-3.5 text-[#A78BFA]" />
                <select
                  value={selectedPlatform}
                  onChange={(e) => setSelectedPlatform(e.target.value)}
                  aria-label="Selecionar região"
                  className="rounded-lg border border-white/[0.08] bg-[#131420] px-2.5 py-1 text-xs font-semibold text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
                >
                  <option value="global">Global</option>
                  {PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.id.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              {availablePatches.some((p) => /\d+\.\d+/.test(p)) && (
                <select
                  value={selectedPatch}
                  onChange={(e) => setSelectedPatch(e.target.value)}
                  aria-label="Selecionar patch"
                  className="rounded-lg border border-white/[0.08] bg-[#131420] px-2.5 py-1 text-xs font-semibold text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
                >
                  <option value="all">Todos os patches</option>
                  {availablePatches.map((p) => (
                    <option key={p} value={p}>
                      Patch {p}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
