"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw, Search } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { PLATFORMS } from "@/lib/riot/regions";
import type { CompStatsRow, TierRank } from "@/types/tft";
import { ComponentFilterBar } from "./ComponentFilterBar";
import { CompCard } from "./CompCard";
import { CompDetailDrawer } from "./CompDetailDrawer";

const TIERS: Array<"ALL" | TierRank> = ["ALL", "S", "A", "B", "C"];

export function CompsView() {
  const { data: cdragon } = useCDragon();
  const [comps, setComps] = useState<CompStatsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("global");
  const [tier, setTier] = useState<"ALL" | TierRank>("ALL");
  const [sort, setSort] = useState<"avp" | "top4" | "win" | "games">("avp");
  const [selectedComponents, setSelectedComponents] = useState<string[]>([]);
  const [activeComp, setActiveComp] = useState<CompStatsRow | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({ platform, sort });
        if (tier !== "ALL") params.set("tier", tier);

        const res = await fetch(`/api/comps?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) setComps(json.comps ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Erro ao carregar composições."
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
  }, [platform, tier, sort]);

  const handleToggleComponent = (apiName: string) => {
    setSelectedComponents((prev) =>
      prev.includes(apiName)
        ? prev.filter((id) => id !== apiName)
        : [...prev, apiName]
    );
  };

  const filteredComps = useMemo(() => {
    const q = search.trim().toLowerCase();

    return comps
      .map((comp) => {
        // 1. Busca unificada: nome da comp, campeão, trait ou item
        if (q) {
          const matchesName = comp.name.toLowerCase().includes(q);
          const matchesUnit = comp.core_units.some((u) => {
            const champName =
              cdragon?.champions[u.unit_id]?.name.toLowerCase() ?? "";
            return (
              u.unit_id.toLowerCase().includes(q) || champName.includes(q)
            );
          });
          const matchesTrait = comp.core_traits.some((t) => {
            const traitName =
              cdragon?.traits[t.trait_id]?.name.toLowerCase() ?? "";
            return (
              t.trait_id.toLowerCase().includes(q) || traitName.includes(q)
            );
          });
          const matchesItem = comp.core_units.some((u) =>
            u.best_items.some((itemId) => {
              const itemName =
                cdragon?.items[itemId]?.name.toLowerCase() ?? "";
              return (
                itemId.toLowerCase().includes(q) || itemName.includes(q)
              );
            })
          );

          if (!matchesName && !matchesUnit && !matchesTrait && !matchesItem) {
            return null;
          }
        }

        // 2. Filtro "Componentes na Mão"
        let matchedComponentsCount = 0;
        if (selectedComponents.length > 0 && cdragon) {
          const compItems = new Set<string>();
          for (const u of comp.core_units) {
            for (const itemId of u.best_items) {
              compItems.add(itemId);
            }
          }

          const usedComponents = new Set<string>();
          for (const itemId of compItems) {
            const recipe = cdragon.items[itemId]?.composition ?? [];
            for (const c of recipe) {
              if (selectedComponents.includes(c)) {
                usedComponents.add(c);
              }
            }
          }
          matchedComponentsCount = usedComponents.size;
          if (matchedComponentsCount === 0) return null;
        }

        return { comp, matchedComponentsCount };
      })
      .filter(
        (x): x is { comp: CompStatsRow; matchedComponentsCount: number } =>
          x !== null
      )
      .sort((a, b) => {
        if (selectedComponents.length > 0) {
          if (b.matchedComponentsCount !== a.matchedComponentsCount) {
            return b.matchedComponentsCount - a.matchedComponentsCount;
          }
        }
        return 0;
      });
  }, [comps, search, selectedComponents, cdragon]);

  return (
    <div className="space-y-4">
      {/* Barra de controles */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111520] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar comp, campeão, trait ou item..."
            className="w-full rounded-lg border border-slate-700 bg-[#090B10] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de Região */}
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

          {/* Filtro rápido de Tier */}
          <div className="flex items-center rounded-lg border border-slate-700 bg-[#090B10] p-0.5">
            {TIERS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTier(t)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  tier === t
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-400 hover:text-slate-100"
                }`}
              >
                {t === "ALL" ? "Todos" : t}
              </button>
            ))}
          </div>

          {/* Ordenação */}
          <select
            value={sort}
            onChange={(e) =>
              setSort(e.target.value as "avp" | "top4" | "win" | "games")
            }
            className="rounded-lg border border-slate-700 bg-[#090B10] px-3 py-2 text-sm text-slate-200 focus:border-amber-400 focus:outline-none"
          >
            <option value="avp">Ordenar: Menor AVP</option>
            <option value="top4">Ordenar: Maior Top 4%</option>
            <option value="win">Ordenar: Maior Win%</option>
            <option value="games">Ordenar: Mais Jogada</option>
          </select>
        </div>
      </div>

      {/* Barra Componentes na Mão */}
      <ComponentFilterBar
        selectedComponents={selectedComponents}
        onToggleComponent={handleToggleComponent}
        onClear={() => setSelectedComponents([])}
      />

      {/* Lista de Comps */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-xl border border-slate-800 bg-[#111520]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          <p className="font-semibold">Erro ao carregar composições</p>
          <p className="mt-1 text-rose-300/80">{error}</p>
        </div>
      ) : filteredComps.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-[#111520] p-10 text-center">
          <p className="text-base font-semibold text-slate-200">
            Nenhuma composição encontrada
          </p>
          <p className="mt-1 text-sm text-slate-400">
            {comps.length === 0
              ? "Ainda não há partidas sincronizadas para esta região. Use a aba Sync para coletar dados da Riot API."
              : "Tente ajustar os filtros de busca, tier ou componentes na mão."}
          </p>
          {comps.length === 0 && (
            <Link
              href="/sync"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Ir para Painel de Sync
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredComps.map(({ comp, matchedComponentsCount }) => (
            <CompCard
              key={`${comp.comp_key}-${comp.platform}`}
              comp={comp}
              matchedComponentsCount={matchedComponentsCount}
              onSelect={setActiveComp}
            />
          ))}
        </div>
      )}

      <CompDetailDrawer comp={activeComp} onClose={() => setActiveComp(null)} />
    </div>
  );
}
