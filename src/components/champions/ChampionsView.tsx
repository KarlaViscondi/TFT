"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  getCostFrameClass,
  normalizeText,
} from "@/lib/cdragon/assets";
import type { UnitStatsRow } from "@/types/tft";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";

const COST_PILLS: Array<{ value: number | "ALL"; label: string }> = [
  { value: "ALL", label: "Todos" },
  { value: 1, label: "1" },
  { value: 2, label: "2" },
  { value: 3, label: "3" },
  { value: 4, label: "4" },
  { value: 5, label: "5" },
  { value: 6, label: "6/7" },
];

export function ChampionsView() {
  const { data: cdragon, selectedPlatform, selectedPatch } = useCDragon();
  const [units, setUnits] = useState<UnitStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [costFilter, setCostFilter] = useState<number | "ALL">("ALL");
  const [traitFilter, setTraitFilter] = useState("ALL");
  const [sort, setSort] = useState<
    "avp" | "top4" | "win" | "games" | "three_star"
  >("avp");
  const [search, setSearch] = useState("");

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
        const res = await fetch(`/api/champions?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) setUnits(json.units ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar campeões."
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

  const availableTraits = useMemo(() => {
    if (!cdragon) return [];
    const set = new Set<string>();
    Object.values(cdragon.champions).forEach((c) => {
      c.traits.forEach((t) => set.add(t));
    });
    return [...set].sort();
  }, [cdragon]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    return units.filter((u) => {
      const champ = cdragon?.champions[u.unit_id];
      const cost = champ?.cost ?? 1;
      const name = champ?.name ?? u.unit_id;
      const traits = champ?.traits ?? [];

      if (costFilter !== "ALL") {
        if (costFilter === 6) {
          if (cost < 6) return false;
        } else if (cost !== costFilter) {
          return false;
        }
      }
      if (traitFilter !== "ALL" && !traits.includes(traitFilter)) return false;
      if (
        q &&
        !normalizeText(name).includes(q) &&
        !normalizeText(u.unit_id).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [units, cdragon, costFilter, traitFilter, search]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Estatísticas de Unidades
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Desempenho individual por custo, trait, taxa de 3★ e top 3 itens BiS em{" "}
          <span className="font-semibold uppercase text-[#C4B5FD]">
            {selectedPlatform}
          </span>
          .
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar campeão..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Pílulas rápidas de Custo */}
            <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
              {COST_PILLS.map((pill) => (
                <button
                  key={String(pill.value)}
                  type="button"
                  onClick={() => setCostFilter(pill.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                    costFilter === pill.value
                      ? "bg-[#8B5CF6] text-white"
                      : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <select
              value={traitFilter}
              onChange={(e) => setTraitFilter(e.target.value)}
              className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="ALL">Todas as Traits</option>
              {availableTraits.map((tr) => (
                <option key={tr} value={tr}>
                  {tr}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) =>
                setSort(
                  e.target.value as
                    | "avp"
                    | "top4"
                    | "win"
                    | "games"
                    | "three_star"
                )
              }
              className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="avp">Ordenar: Menor AVP</option>
              <option value="top4">Ordenar: Maior Top 4%</option>
              <option value="win">Ordenar: Maior Win%</option>
              <option value="games">Ordenar: Mais Jogado</option>
              <option value="three_star">Ordenar: Taxa de 3★</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]" />
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center text-sm text-[#9CA3AF]">
          Nenhum campeão encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#131420]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] bg-[#0D0E17] text-xs uppercase text-[#9CA3AF]">
              <tr>
                <th className="px-4 py-3">Unidade</th>
                <th className="px-4 py-3">Custo</th>
                <th className="px-4 py-3">AVP</th>
                <th className="px-4 py-3">Top 4%</th>
                <th className="px-4 py-3">Win%</th>
                <th className="px-4 py-3">Taxa 3★</th>
                <th className="px-4 py-3">Jogos</th>
                <th className="px-4 py-3">Top 3 Itens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((u) => {
                const champ = cdragon?.champions[u.unit_id];
                const cost = champ?.cost ?? 1;
                const frameClass = getCostFrameClass(cost);
                return (
                  <tr
                    key={`${u.unit_id}-${u.platform}`}
                    className="hover:bg-[#191B2B] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/champions/${encodeURIComponent(
                          u.unit_id
                        )}?region=${encodeURIComponent(
                          selectedPlatform
                        )}&patch=${encodeURIComponent(selectedPatch)}`}
                        className="group flex items-center gap-3"
                      >
                        <ChampionTooltip
                          unitId={u.unit_id}
                          fallbackItems={u.best_items}
                        >
                          <div className={`h-10 w-10 rounded-lg ${frameClass}`}>
                            <div className="relative z-10 h-full w-full overflow-hidden rounded-[6px] bg-[#0A0A10]">
                              {champ?.icon ? (
                                <img
                                  src={champ.icon}
                                  alt={champ.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="flex h-full w-full items-center justify-center text-xs text-[#9CA3AF]">
                                  ?
                                </span>
                              )}
                            </div>
                          </div>
                        </ChampionTooltip>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-[#F4F4F8] group-hover:text-[#C4B5FD] transition-colors">
                              {champ?.name ?? u.unit_id}
                            </p>
                            <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] opacity-0 group-hover:opacity-100 group-hover:text-[#A78BFA] transition-all" />
                          </div>
                          <p className="text-xs text-[#9CA3AF]">
                            {champ?.traits.join(" • ") || "—"}
                          </p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-[#9CA3AF]">
                      {cost}
                    </td>
                    <td
                      className={`px-4 py-3 font-extrabold ${getAvpTextClass(
                        Number(u.avg_placement)
                      )}`}
                    >
                      {Number(u.avg_placement).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-[#F4F4F8]">
                      {Number(u.top4_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#C4B5FD]">
                      {Number(u.win_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-amber-300">
                      {Number(u.three_star_rate ?? 0).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-[#9CA3AF]">
                      {u.games_played}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {(u.best_items ?? []).slice(0, 3).map((itemId, idx) => (
                          <ItemIconWithTooltip
                            key={`${itemId}-${idx}`}
                            itemId={itemId}
                            size={24}
                          />
                        ))}
                      </div>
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
