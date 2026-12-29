"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { PLATFORMS } from "@/lib/riot/regions";
import type { ItemStatsRow } from "@/types/tft";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";
import { UnitAvatar } from "@/components/ui/UnitAvatar";

export function ItemsView() {
  const { data: cdragon } = useCDragon();
  const [items, setItems] = useState<ItemStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [platform, setPlatform] = useState("global");
  const [sort, setSort] = useState<"avp" | "top4" | "win" | "games">("avp");
  const [search, setSearch] = useState("");
  const [onlyCraftable, setOnlyCraftable] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ platform, sort });
        const res = await fetch(`/api/items?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) setItems(json.items ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar itens."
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((row) => {
      const info = cdragon?.items[row.item_id];
      if (onlyCraftable && info && !info.isCraftable) return false;
      const name = info?.name ?? row.item_id;
      if (
        q &&
        !name.toLowerCase().includes(q) &&
        !row.item_id.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, cdragon, search, onlyCraftable]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111520] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar item..."
            className="w-full rounded-lg border border-slate-700 bg-[#090B10] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-xs font-medium text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyCraftable}
              onChange={(e) => setOnlyCraftable(e.target.checked)}
              className="accent-amber-500"
            />
            Apenas itens combináveis
          </label>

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
            value={sort}
            onChange={(e) =>
              setSort(e.target.value as "avp" | "top4" | "win" | "games")
            }
            className="rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="avp">Menor AVP</option>
            <option value="top4">Maior Top 4%</option>
            <option value="win">Maior Win%</option>
            <option value="games">Mais Usado</option>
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
          Nenhum item encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#111520]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-[#0D1018] text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Receita</th>
                <th className="px-4 py-3">AVP</th>
                <th className="px-4 py-3">Top 4%</th>
                <th className="px-4 py-3">Win%</th>
                <th className="px-4 py-3">Jogos</th>
                <th className="px-4 py-3">Melhores Campeões</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {filtered.map((row) => {
                const info = cdragon?.items[row.item_id];
                const recipe = info?.composition ?? [];
                return (
                  <tr
                    key={`${row.item_id}-${row.platform}`}
                    className="hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ItemIconWithTooltip itemId={row.item_id} size={32} />
                        <div>
                          <p className="font-semibold text-slate-100">
                            {info?.name ?? row.item_id}
                          </p>
                          <p className="max-w-xs truncate text-xs text-slate-400">
                            {info?.desc || "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {recipe.length === 2 ? (
                        <div className="flex items-center gap-1.5">
                          <ItemIconWithTooltip itemId={recipe[0]} size={22} />
                          <span className="text-xs text-slate-500">+</span>
                          <ItemIconWithTooltip itemId={recipe[1]} size={22} />
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">Especial</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-400">
                      {Number(row.avg_placement).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-slate-200">
                      {Number(row.top4_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-amber-300">
                      {Number(row.win_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      {row.games_played}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {(row.best_holders ?? []).slice(0, 4).map((h) => (
                          <UnitAvatar
                            key={h.unit_id}
                            unitId={h.unit_id}
                            size="sm"
                            showName={false}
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
