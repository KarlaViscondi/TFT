"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Info, LayoutGrid, Search, Table2 } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { normalizeText } from "@/lib/cdragon/assets";
import type {
  AugmentCategory,
  AugmentTier,
  CDragonAugment,
  CompStatsRow,
  TierRank,
} from "@/types/tft";
import { AugmentIcon } from "@/components/ui/AugmentIcon";
import { AugmentTooltip } from "@/components/ui/AugmentTooltip";

interface ScoredAugment {
  augment: CDragonAugment;
  score: number;
  tier: TierRank;
}

const TIER_ORDER: TierRank[] = ["S", "A", "B", "C"];

const AUGMENT_TIER_ROW_STYLE: Record<TierRank, string> = {
  S: "bg-gradient-to-br from-rose-500 via-fuchsia-600 to-[#8B5CF6] text-white border-fuchsia-400/50",
  A: "bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 border-amber-300/60",
  B: "bg-gradient-to-br from-sky-500 to-blue-600 text-white border-sky-400/50",
  C: "bg-[#1F2235] text-[#9CA3AF] border-white/[0.12]",
};

const RARITY_ORDER: Record<AugmentTier, number> = {
  silver: 0,
  gold: 1,
  prismatic: 2,
};

const RARITY_LABEL: Record<AugmentTier, string> = {
  silver: "Prata",
  gold: "Ouro",
  prismatic: "Prismático",
};

const CATEGORY_GROUP_LABEL: Record<AugmentCategory, string> = {
  trait: "Trait",
  econ: "Econ",
  reroll: "Econ",
  items: "Itens",
  combat_ap: "Combate",
  combat_ad: "Combate",
  combat_tank: "Combate",
  combat_general: "Combate",
};

export function AugmentsTierView() {
  const { data: cdragon, selectedPlatform, selectedPatch } = useCDragon();
  const [comps, setComps] = useState<CompStatsRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<"tierlist" | "table">("tierlist");
  const [rarityFilter, setRarityFilter] = useState<"ALL" | AugmentTier>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | "Econ" | "Itens" | "Combate" | "Trait"
  >("ALL");
  const [search, setSearch] = useState("");
  const [tableSort, setTableSort] = useState<"tier" | "name" | "rarity">(
    "tier"
  );

  useEffect(() => {
    let cancelled = false;
    async function loadComps() {
      try {
        setLoading(true);
        const res = await fetch(
          `/api/comps?platform=${encodeURIComponent(
            selectedPlatform
          )}&patch=${encodeURIComponent(selectedPatch)}&sort=meta`
        );
        if (res.ok) {
          const json = await res.json();
          if (!cancelled) setComps(json.comps ?? []);
        }
      } catch {
        // fallback silencioso
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadComps();
    return () => {
      cancelled = true;
    };
  }, [selectedPlatform, selectedPatch]);

  const rankedAugments = useMemo<ScoredAugment[]>(() => {
    if (!cdragon) return [];
    const allAugs = Object.values(cdragon.augments ?? {});
    if (allAugs.length === 0) return [];

    // Pontua traits presentes em comps Tier S e Tier A
    const traitMetaWeight = new Map<string, number>();
    for (const c of comps) {
      if (c.tier !== "S" && c.tier !== "A") continue;
      const weight = c.tier === "S" ? 42 : 24;
      for (const tr of c.core_traits.slice(0, 3)) {
        const idKey = tr.trait_id.toLowerCase();
        traitMetaWeight.set(idKey, Math.max(traitMetaWeight.get(idKey) ?? 0, weight));
        const trName = cdragon.traits[tr.trait_id]?.name?.toLowerCase();
        if (trName) {
          traitMetaWeight.set(
            trName,
            Math.max(traitMetaWeight.get(trName) ?? 0, weight)
          );
        }
      }
    }

    const scored = allAugs.map((aug) => {
      let score = 15;

      // Sinergia com traits do topo do meta
      let bestTraitBonus = 0;
      for (const at of aug.associatedTraits) {
        const w = traitMetaWeight.get(at.toLowerCase()) ?? 0;
        if (w > bestTraitBonus) bestTraitBonus = w;
      }
      if (bestTraitBonus > 0) {
        score += bestTraitBonus;
      } else if (aug.category === "trait") {
        score -= 10;
      }

      // Bônus flexível por categoria
      if (aug.category === "items") score += 26;
      else if (aug.category === "econ" || aug.category === "reroll") score += 24;
      else if (aug.category === "combat_general") score += 22;
      else if (
        aug.category === "combat_ap" ||
        aug.category === "combat_ad" ||
        aug.category === "combat_tank"
      ) {
        score += 18;
      }

      // Leve desempate determinístico por raridade
      if (aug.tier === "prismatic") score += 3;
      else if (aug.tier === "gold") score += 2;

      return { aug, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const n = scored.length;
    const sCut = Math.ceil(n * 0.15);
    const aCut = Math.ceil(n * 0.45);
    const bCut = Math.ceil(n * 0.8);

    return scored.map((entry, idx) => {
      const tier: TierRank =
        idx < sCut ? "S" : idx < aCut ? "A" : idx < bCut ? "B" : "C";
      return { augment: entry.aug, score: entry.score, tier };
    });
  }, [cdragon, comps]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    const seenKeys = new Set<string>();

    return rankedAugments.filter(({ augment }) => {
      if (rarityFilter !== "ALL" && augment.tier !== rarityFilter) return false;
      const catGroup = CATEGORY_GROUP_LABEL[augment.category];
      if (categoryFilter !== "ALL" && catGroup !== categoryFilter) return false;

      if (
        q &&
        !normalizeText(augment.name).includes(q) &&
        !normalizeText(augment.formattedDesc).includes(q)
      ) {
        return false;
      }

      // Evita duplicatas idênticas na mesma grade
      const dedupKey = `${augment.name.toLowerCase()}_${augment.tier}`;
      if (seenKeys.has(dedupKey)) return false;
      seenKeys.add(dedupKey);
      return true;
    });
  }, [rankedAugments, rarityFilter, categoryFilter, search]);

  const groupedByTier = useMemo(() => {
    const map: Record<TierRank, ScoredAugment[]> = {
      S: [],
      A: [],
      B: [],
      C: [],
    };
    for (const item of filtered) {
      map[item.tier].push(item);
    }
    // Ordena dentro de cada linha: Prata -> Ouro -> Prismático
    for (const t of TIER_ORDER) {
      map[t].sort(
        (a, b) =>
          RARITY_ORDER[a.augment.tier] - RARITY_ORDER[b.augment.tier] ||
          a.augment.name.localeCompare(b.augment.name)
      );
    }
    return map;
  }, [filtered]);

  const tableRows = useMemo(() => {
    const copy = [...filtered];
    const tOrder: Record<TierRank, number> = { S: 0, A: 1, B: 2, C: 3 };
    copy.sort((a, b) => {
      if (tableSort === "name") {
        return a.augment.name.localeCompare(b.augment.name);
      }
      if (tableSort === "rarity") {
        return RARITY_ORDER[b.augment.tier] - RARITY_ORDER[a.augment.tier];
      }
      return tOrder[a.tier] - tOrder[b.tier] || b.score - a.score;
    });
    return copy;
  }, [filtered, tableSort]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Tier List de Aprimoramentos
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          Ranking que cruza os aprimoramentos do Set atual com as composições Tier S e A de{" "}
          <span className="font-semibold uppercase text-[#C4B5FD]">
            {selectedPlatform}
          </span>
          .
        </p>
        <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#131420] px-3 py-1.5 text-xs text-[#9CA3AF]">
          <Info className="h-3.5 w-3.5 shrink-0 text-[#A78BFA]" />
          <span>
            Nota: a Riot API não fornece estatísticas de AVP para aprimoramentos — este ranking reflete a sinergia com as composições Tier S/A do meta.
          </span>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar aprimoramento por nome ou descrição..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Toggle Tier List | Tabela */}
            <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("tierlist")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  viewMode === "tierlist"
                    ? "bg-[#8B5CF6] text-white"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Tier List
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                  viewMode === "table"
                    ? "bg-[#8B5CF6] text-white"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                Tabela
              </button>
            </div>
          </div>
        </div>

        {/* Filtros de Raridade e Categoria */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[#9CA3AF]">
              Raridade:
            </span>
            {(
              [
                { id: "ALL", label: "Todos", dot: "" },
                { id: "silver", label: "Prata", dot: "bg-[#94A3B8]" },
                { id: "gold", label: "Ouro", dot: "bg-[#F59E0B]" },
                {
                  id: "prismatic",
                  label: "Prismático",
                  dot: "bg-gradient-to-r from-[#22D3EE] via-[#A855F7] to-[#EC4899]",
                },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRarityFilter(r.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  rarityFilter === r.id
                    ? "border-[#8B5CF6]/60 bg-[#8B5CF6]/20 text-[#C4B5FD]"
                    : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {r.dot && <span className={`h-2 w-2 rounded-full ${r.dot}`} />}
                {r.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-semibold text-[#9CA3AF]">
              Categoria:
            </span>
            {(["ALL", "Econ", "Itens", "Combate", "Trait"] as const).map(
              (cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                    categoryFilter === cat
                      ? "border-[#8B5CF6]/60 bg-[#8B5CF6]/20 text-[#C4B5FD]"
                      : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:text-[#F4F4F8]"
                  }`}
                >
                  {cat === "ALL" ? "Todos" : cat}
                </button>
              )
            )}
          </div>
        </div>
      </div>

      {/* Conteúdo */}
      {loading || !cdragon ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center text-sm text-[#9CA3AF]">
          Nenhum aprimoramento encontrado para os filtros selecionados.
        </div>
      ) : viewMode === "tierlist" ? (
        <div className="space-y-3">
          {TIER_ORDER.map((tier) => {
            const items = groupedByTier[tier];
            if (items.length === 0) return null;
            return (
              <div
                key={tier}
                className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#131420] sm:flex-row"
              >
                <div
                  className={`flex w-full shrink-0 items-center justify-center border-b py-3 sm:w-20 sm:border-b-0 sm:border-r ${AUGMENT_TIER_ROW_STYLE[tier]}`}
                >
                  <span className="text-2xl font-black tracking-tight">
                    {tier}
                  </span>
                </div>

                <div className="grid flex-1 grid-cols-4 gap-3 p-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10">
                  {items.map(({ augment }) => (
                    <AugmentTooltip key={augment.apiName} augment={augment}>
                      <div className="flex w-full flex-col items-center gap-1.5 text-center">
                        <AugmentIcon
                          augment={augment}
                          size={42}
                          className="transition-transform duration-200 hover:scale-110"
                        />
                        <span className="line-clamp-2 w-full text-[11px] font-medium leading-tight text-[#D1D5DB]">
                          {augment.name}
                        </span>
                      </div>
                    </AugmentTooltip>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#131420]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] bg-[#0D0E17] text-xs uppercase text-[#9CA3AF]">
              <tr>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setTableSort("tier")}
                    className="hover:text-[#F4F4F8]"
                  >
                    Tier {tableSort === "tier" ? "▼" : ""}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setTableSort("name")}
                    className="hover:text-[#F4F4F8]"
                  >
                    Aprimoramento {tableSort === "name" ? "▲" : ""}
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setTableSort("rarity")}
                    className="hover:text-[#F4F4F8]"
                  >
                    Raridade {tableSort === "rarity" ? "▼" : ""}
                  </button>
                </th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Descrição</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {tableRows.map(({ augment, tier }) => (
                <tr
                  key={augment.apiName}
                  className="hover:bg-[#191B2B] transition-colors"
                >
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border text-xs font-extrabold ${AUGMENT_TIER_ROW_STYLE[tier]}`}
                    >
                      {tier}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <AugmentTooltip augment={augment}>
                      <div className="flex items-center gap-2.5">
                        <AugmentIcon augment={augment} size={32} />
                        <span className="font-semibold text-[#F4F4F8]">
                          {augment.name}
                        </span>
                      </div>
                    </AugmentTooltip>
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-[#D1D5DB]">
                    {RARITY_LABEL[augment.tier]}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5 text-xs font-medium text-[#C4B5FD]">
                      {CATEGORY_GROUP_LABEL[augment.category]}
                    </span>
                  </td>
                  <td className="max-w-md px-4 py-3 text-xs text-[#9CA3AF]">
                    <p className="line-clamp-2">{augment.formattedDesc}</p>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
