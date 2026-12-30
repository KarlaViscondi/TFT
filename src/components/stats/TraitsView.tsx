"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  getCostFrameClass,
  normalizeText,
} from "@/lib/cdragon/assets";
import type { TraitStatsRow } from "@/types/tft";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";

function getTraitStyleMeta(style: number): {
  label: string;
  badgeClass: string;
  iconFilter: string;
} {
  if (style >= 4) {
    return {
      label: "Prismático",
      badgeClass:
        "border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 via-purple-500/20 to-pink-500/20 text-cyan-200",
      iconFilter: "brightness(1.3) saturate(1.2)",
    };
  }
  if (style === 3) {
    return {
      label: "Ouro",
      badgeClass: "border-amber-400/50 bg-amber-500/15 text-amber-300",
      iconFilter: "sepia(0.9) saturate(3) brightness(1.1)",
    };
  }
  if (style === 2) {
    return {
      label: "Prata",
      badgeClass: "border-slate-400/50 bg-slate-400/15 text-slate-200",
      iconFilter: "grayscale(1) brightness(1.3)",
    };
  }
  return {
    label: "Bronze",
    badgeClass: "border-orange-700/60 bg-orange-950/50 text-orange-300",
    iconFilter: "sepia(0.8) saturate(1.8) hue-rotate(-15deg) brightness(0.9)",
  };
}

export function TraitsView() {
  const { data: cdragon, selectedPlatform, selectedPatch } = useCDragon();
  const [traits, setTraits] = useState<TraitStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [minStyle, setMinStyle] = useState<number>(0);
  const [sort, setSort] = useState<"avp" | "top4" | "win" | "games" | "pick">(
    "avp"
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({
          platform: selectedPlatform,
          patch: selectedPatch,
          sort,
        });
        const res = await fetch(`/api/traits?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) setTraits(json.traits ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar sinergias."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [selectedPlatform, selectedPatch, sort]);

  // Mapeia campeões por trait (em lowercase)
  const championsByTraitName = useMemo(() => {
    const map = new Map<
      string,
      Array<{ apiName: string; name: string; cost: number; icon: string }>
    >();
    if (!cdragon) return map;

    for (const champ of Object.values(cdragon.champions)) {
      for (const trName of champ.traits) {
        const key = trName.toLowerCase();
        const list = map.get(key) ?? [];
        list.push(champ);
        map.set(key, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.cost - b.cost);
    }
    return map;
  }, [cdragon]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    return traits.filter((t) => {
      if (minStyle > 0 && t.style < minStyle) return false;
      const traitInfo = cdragon?.traits[t.trait_id];
      const name = traitInfo?.name ?? t.trait_id;
      if (
        q &&
        !normalizeText(name).includes(q) &&
        !normalizeText(t.trait_id).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [traits, cdragon, minStyle, search]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Estatísticas de Sinergias
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Desempenho por Trait + Breakpoint ativo em{" "}
          <span className="font-semibold uppercase text-[#C4B5FD]">
            {selectedPlatform}
          </span>
          .
        </p>
      </div>

      {/* Filtros */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar sinergia..."
            className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
            {[
              { val: 0, label: "Todos" },
              { val: 2, label: "Prata+" },
              { val: 3, label: "Ouro+" },
              { val: 4, label: "Prismático" },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                onClick={() => setMinStyle(opt.val)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  minStyle === opt.val
                    ? "bg-[#8B5CF6] text-white"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as "avp" | "top4" | "win" | "games" | "pick"
              )
            }
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="avp">Ordenar: Menor AVP</option>
            <option value="top4">Ordenar: Maior Top 4%</option>
            <option value="win">Ordenar: Maior Win%</option>
            <option value="games">Ordenar: Mais Jogadas</option>
            <option value="pick">Ordenar: Maior Pick Rate</option>
          </select>
        </div>
      </div>

      {/* Tabela */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]" />
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center text-sm text-[#9CA3AF]">
          Nenhuma sinergia encontrada. Caso tenha acabado de atualizar, clique em &quot;Reprocessar Agregador&quot; na aba Sync.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#131420]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] bg-[#0D0E17] text-xs uppercase text-[#9CA3AF]">
              <tr>
                <th className="px-4 py-3">Sinergia</th>
                <th className="px-4 py-3">Nível</th>
                <th className="px-4 py-3">Campeões</th>
                <th className="px-4 py-3">AVP</th>
                <th className="px-4 py-3">Top 4%</th>
                <th className="px-4 py-3">Win%</th>
                <th className="px-4 py-3">Pick Rate</th>
                <th className="px-4 py-3">Jogos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((t) => {
                const traitInfo = cdragon?.traits[t.trait_id];
                const traitName = traitInfo?.name ?? t.trait_id;
                const styleMeta = getTraitStyleMeta(t.style);
                const traitChamps =
                  championsByTraitName.get(traitName.toLowerCase()) ?? [];

                return (
                  <tr
                    key={`${t.trait_id}-${t.num_units}-${t.platform}`}
                    className="hover:bg-[#191B2B] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-1.5">
                          {traitInfo?.icon ? (
                            <img
                              src={traitInfo.icon}
                              alt={traitName}
                              style={{ filter: styleMeta.iconFilter }}
                              className="h-full w-full object-contain"
                            />
                          ) : (
                            <span className="text-xs font-bold text-[#9CA3AF]">
                              {traitName.slice(0, 2)}
                            </span>
                          )}
                        </div>
                        <span className="font-bold text-[#F4F4F8]">
                          {t.num_units} {traitName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-bold ${styleMeta.badgeClass}`}
                      >
                        {styleMeta.label}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {traitChamps.slice(0, 7).map((c) => (
                          <ChampionTooltip key={c.apiName} unitId={c.apiName}>
                            <div
                              className={`h-7 w-7 rounded-md ${getCostFrameClass(
                                c.cost
                              )}`}
                            >
                              <div className="h-full w-full overflow-hidden rounded-[4px] bg-[#0A0A10]">
                                {c.icon && (
                                  <img
                                    src={c.icon}
                                    alt={c.name}
                                    className="h-full w-full object-cover"
                                  />
                                )}
                              </div>
                            </div>
                          </ChampionTooltip>
                        ))}
                      </div>
                    </td>
                    <td
                      className={`px-4 py-3 font-extrabold ${getAvpTextClass(
                        Number(t.avg_placement)
                      )}`}
                    >
                      {Number(t.avg_placement).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-[#F4F4F8]">
                      {Number(t.top4_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#C4B5FD]">
                      {Number(t.win_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-[#D1D5DB]">
                      {Number(t.pick_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-[#9CA3AF]">
                      {t.games_played}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
