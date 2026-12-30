"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Crown, RefreshCw, Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getAvpTextClass } from "@/lib/cdragon/assets";

interface TacticianRow {
  id: string;
  name: string;
  species: string;
  rarity: string;
  icon: string;
  games: number;
  pickRate: number;
  avgPlacement: number;
  top4Rate: number;
  winRate: number;
}

const RARITY_PT_BR: Record<string, string> = {
  Default: "Padrão",
  Rare: "Raro",
  Epic: "Épico",
  Legendary: "Lendário",
  Mythic: "Mítico",
  Prestige: "Prestígio",
  Ultimate: "Prestígio",
};

function translateRarity(rarity: string): string {
  return RARITY_PT_BR[rarity] ?? rarity;
}

export function TacticiansView() {
  const { selectedPlatform, selectedPatch } = useCDragon();
  const [hasData, setHasData] = useState(true);
  const [tacticians, setTacticians] = useState<TacticianRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"games" | "avp" | "top4" | "win">("games");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const res = await fetch(
          `/api/stats/tacticians?region=${encodeURIComponent(
            selectedPlatform
          )}&patch=${encodeURIComponent(selectedPatch)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (!cancelled) {
            setHasData(Boolean(json.hasCompanionData));
            setTacticians(json.tacticians ?? []);
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedPlatform, selectedPatch]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tacticians.filter((t) => {
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.species.toLowerCase().includes(q)
      );
    });

    list.sort((a, b) => {
      if (sort === "top4") return b.top4Rate - a.top4Rate;
      if (sort === "win") return b.winRate - a.winRate;
      if (sort === "avp") {
        // Prioriza amostras com >= 3 jogos quando ordenar por AVP
        const aEnough = a.games >= 3 ? 0 : 1;
        const bEnough = b.games >= 3 ? 0 : 1;
        if (aEnough !== bEnough) return aEnough - bEnough;
        return a.avgPlacement - b.avgPlacement;
      }
      return b.games - a.games || a.avgPlacement - b.avgPlacement;
    });
    return list;
  }, [tacticians, search, sort]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Estatísticas de Estrategistas
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Desempenho das Pequenas Lendas e Chibis em{" "}
          <span className="font-semibold uppercase text-[#C4B5FD]">
            {selectedPlatform}
          </span>
          .
        </p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]" />
      ) : !hasData ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-white/[0.08] bg-[#131420] p-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 text-[#C4B5FD]">
            <Crown className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-[#F4F4F8]">
            Dados de Estrategistas ainda não coletados
          </h2>
          <p className="mt-2 max-w-md text-sm text-[#9CA3AF]">
            As partidas antigas no banco não incluíam o campo{" "}
            <code className="text-[#C4B5FD]">companion</code>. O coletor já foi
            atualizado — sincronize novas partidas na aba Sync para começar a
            exibir as Pequenas Lendas e Chibis!
          </p>
          <Link
            href="/sync"
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-bold text-white hover:bg-[#A78BFA] transition-colors"
          >
            <RefreshCw className="h-4 w-4" />
            Ir para Sync
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar Pequena Lenda ou Chibi..."
                className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
              />
            </div>

            <select
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as "games" | "avp" | "top4" | "win")
              }
              className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="games">Ordenar: Mais Jogados</option>
              <option value="avp">Ordenar: Menor AVP</option>
              <option value="top4">Ordenar: Maior Top 4%</option>
              <option value="win">Ordenar: Maior Win%</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#131420]">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-white/[0.08] bg-[#0D0E17] text-xs uppercase text-[#9CA3AF]">
                <tr>
                  <th className="px-4 py-3">Estrategista</th>
                  <th className="px-4 py-3">Raridade</th>
                  <th className="px-4 py-3">AVP</th>
                  <th className="px-4 py-3">Top 4%</th>
                  <th className="px-4 py-3">Win%</th>
                  <th className="px-4 py-3">Pick Rate</th>
                  <th className="px-4 py-3">Jogos</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filtered.map((t) => (
                  <tr
                    key={t.id}
                    className="hover:bg-[#191B2B] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-white/[0.12] bg-[#0A0A10]">
                          {t.icon ? (
                            <img
                              src={t.icon}
                              alt={t.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-xs font-bold text-[#9CA3AF]">
                              {t.name.slice(0, 2)}
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-[#F4F4F8]">
                            {t.name}
                          </p>
                          {t.species &&
                            !t.species.includes("_") &&
                            t.species.toLowerCase() !== t.name.toLowerCase() && (
                              <p className="text-xs text-[#9CA3AF]">
                                {t.species}
                              </p>
                            )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5 text-xs font-medium text-[#C4B5FD]">
                        {translateRarity(t.rarity)}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 font-extrabold ${getAvpTextClass(
                        t.avgPlacement
                      )}`}
                    >
                      {t.avgPlacement.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-[#F4F4F8]">
                      {t.top4Rate.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#C4B5FD]">
                      {t.winRate.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-[#D1D5DB]">
                      {t.pickRate.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-[#9CA3AF]">{t.games}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
