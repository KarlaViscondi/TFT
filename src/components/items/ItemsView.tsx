"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  normalizeText,
  resolveItem,
} from "@/lib/cdragon/assets";
import type { CDragonItem, ItemStatsRow } from "@/types/tft";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";
import { UnitAvatar } from "@/components/ui/UnitAvatar";

type ItemTypeFilter = "craftable" | "radiant" | "artifact" | "emblem" | "all";

const ITEM_TYPE_TABS: Array<{ id: ItemTypeFilter; label: string }> = [
  { id: "craftable", label: "Combináveis" },
  { id: "radiant", label: "Radiantes" },
  { id: "artifact", label: "Artefatos" },
  { id: "emblem", label: "Emblemas" },
  { id: "all", label: "Todos" },
];

function classifyItemType(itemId: string, info?: CDragonItem): ItemTypeFilter {
  const id = `${itemId} ${info?.apiName ?? ""} ${info?.name ?? ""}`.toLowerCase();
  if (/emblem|crest|crown|esp[áa]tula/.test(id) && !info?.isCraftable) {
    return "emblem";
  }
  if (/radiant|radiante/.test(id)) return "radiant";
  if (/artifact|artefato|ornn/.test(id)) return "artifact";
  if (info?.isCraftable) return "craftable";
  if (/emblem|emblema/.test(id)) return "emblem";
  return "all";
}

export function ItemsView() {
  const { data: cdragon, selectedPlatform, selectedPatch } = useCDragon();
  const [items, setItems] = useState<ItemStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [itemType, setItemType] = useState<ItemTypeFilter>("craftable");
  const [sort, setSort] = useState<"avp" | "top4" | "win" | "games">("avp");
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
  }, [selectedPlatform, selectedPatch, sort]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    return items.filter((row) => {
      const info = resolveItem(row.item_id, cdragon?.items);
      if (itemType !== "all") {
        const detected = classifyItemType(row.item_id, info);
        if (detected !== itemType) return false;
      }

      const name = info?.name ?? row.item_id;
      if (
        q &&
        !normalizeText(name).includes(q) &&
        !normalizeText(row.item_id).includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, cdragon, search, itemType]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Estatísticas de Itens & Receitas
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Receitas completas, AVP, Top 4% e melhores portadores em{" "}
          <span className="font-semibold uppercase text-[#C4B5FD]">
            {selectedPlatform}
          </span>
          .
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar item..."
            className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Abas de tipo */}
          <div className="flex flex-wrap items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
            {ITEM_TYPE_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setItemType(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  itemType === tab.id
                    ? "bg-[#8B5CF6] text-white"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={sort}
            onChange={(e) =>
              setSort(e.target.value as "avp" | "top4" | "win" | "games")
            }
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="avp">Ordenar: Menor AVP</option>
            <option value="top4">Ordenar: Maior Top 4%</option>
            <option value="win">Ordenar: Maior Win%</option>
            <option value="games">Ordenar: Mais Usado</option>
          </select>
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
          Nenhum item encontrado para os filtros selecionados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#131420]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] bg-[#0D0E17] text-xs uppercase text-[#9CA3AF]">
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
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((row) => {
                const info = resolveItem(row.item_id, cdragon?.items);
                const recipe = info?.composition ?? [];
                return (
                  <tr
                    key={`${row.item_id}-${row.platform}`}
                    className="hover:bg-[#191B2B] transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ItemIconWithTooltip itemId={row.item_id} size={32} />
                        <div>
                          <p className="font-semibold text-[#F4F4F8]">
                            {info?.name ?? row.item_id}
                          </p>
                          <p className="max-w-xs truncate text-xs text-[#9CA3AF]">
                            {info?.desc || "—"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {recipe.length === 2 ? (
                        <div className="flex items-center gap-1.5">
                          <ItemIconWithTooltip itemId={recipe[0]} size={22} />
                          <span className="text-xs text-[#6B7280]">+</span>
                          <ItemIconWithTooltip itemId={recipe[1]} size={22} />
                        </div>
                      ) : (
                        <span className="text-xs text-[#6B7280]">Especial</span>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3 font-extrabold ${getAvpTextClass(
                        Number(row.avg_placement)
                      )}`}
                    >
                      {Number(row.avg_placement).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-[#F4F4F8]">
                      {Number(row.top4_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#C4B5FD]">
                      {Number(row.win_rate).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-[#9CA3AF]">
                      {row.games_played}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {(row.best_holders ?? []).slice(0, 3).map((h) => (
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
