"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getCostBorderClass } from "@/lib/cdragon/assets";
import { PLATFORMS } from "@/lib/riot/regions";
import type { UnitStatsRow } from "@/types/tft";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";

export function ChampionsView() {
  const { data: cdragon } = useCDragon();
  const [units, setUnits] = useState<UnitStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [platform, setPlatform] = useState("global");
  const [costFilter, setCostFilter] = useState<number | "ALL">("ALL");
  const [traitFilter, setTraitFilter] = useState("ALL");
  const [sort, setSort] = useState<"avp" | "top4" | "win" | "games">("avp");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ platform, sort });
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
  }, [platform, sort]);

  const availableTraits = useMemo(() => {
    if (!cdragon) return [];
    const set = new Set<string>();
    Object.values(cdragon.champions).forEach((c) => {
      c.traits.forEach((t) => set.add(t));
    });
    return [...set].sort();
  }, [cdragon]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return units.filter((u) => {
      const champ = cdragon?.champions[u.unit_id];
      const cost = champ?.cost ?? 1;
      const name = champ?.name ?? u.unit_id;
      const traits = champ?.traits ?? [];

      if (costFilter !== "ALL" && cost !== costFilter) return false;
      if (traitFilter !== "ALL" && !traits.includes(traitFilter)) return false;
      if (
        q &&
        !name.toLowerCase().includes(q) &&
        !u.unit_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [units, cdragon, costFilter, traitFilter, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111520] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar campeão..."
            className="w-full rounded-lg border border-slate-700 bg-[#090B10] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="global">Global (Todas)</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <select
            value={costFilter}
            onChange={(e) =>
              setCostFilter(
                e.target.value === "ALL" ? "ALL" : Number(e.target.value)
              )
            }
            className="rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="ALL">Todos os Custos</option>
            {[1, 2, 3, 4, 5].map((c) => (
              <option key={c} value={c}>
                Custo {c}
              </option>
            ))}
          </select>

          <select
            value={traitFilter}
            onChange={(e) => setTraitFilter(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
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
              setSort(e.target.value as "avp" | "top4" | "win" | "games")
            }
            className="rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="avp">Menor AVP</option>
            <option value="top4">Maior Top 4%</option>
            <option value="win">Maior Win%</option>
            <option value="games">Mais Jogado</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-slate-800 bg-[#111520]" />
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          {error}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111520] p-10 text-center text-sm text-slate-400">
          Nenhum campeão encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111520]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#0D1018] text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Campeão</th>
                <th className="px-4 py-3">Custo</th>
                <th className="px-4 py-3">AVP</th>
                <th className="px-4 py-3">Top 4%</th>
                <th className="px-4 py-3">Win%</th>
                <th className="px-4 py-3">Jogos</th>
                <th className="px-4 py-3">Top 3 Itens</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((u) => {
                const champ = cdragon?.champions[u.unit_id];
                const cost = champ?.cost ?? 1;
                const borderClass = getCostBorderClass(cost);
                return (
                  <tr
                    key={`${u.unit_id}-${u.platform}`}
                    className="hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`h-10 w-10 overflow-hidden rounded-lg border-2 ${borderClass} bg-slate-900`}
                        >
                          {champ?.icon ? (
                            <img
                              src={champ.icon}
                              alt={champ.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                              ?
                            </span>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-100">
                            {champ?.name ?? u.unit_id}
                          </p>
                          <p className="text-xs text-slate-400">
                            {champ?.traits.join(" • ") || "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-300">
                      {cost}
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-400">
                      {Number(u.avg_placement).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-slate-200">
                      {Number(u.top4_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-amber-300">
                      {Number(u.win_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-slate-300">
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
