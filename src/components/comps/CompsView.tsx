"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Clock, RefreshCw, Search, Star } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { normalizeComponentId, normalizeText, resolveItem } from "@/lib/cdragon/assets";
import { isValidPlatform, PLATFORMS } from "@/lib/riot/regions";
import {
  evaluateCompPivot,
  type PivotMatchResult,
} from "@/lib/tft/pivotMatcher";
import type { CompStatsRow, TierRank } from "@/types/tft";
import { HandBuilderBar } from "./HandBuilderBar";
import { CompCard } from "./CompCard";

const TIERS: Array<"ALL" | TierRank> = ["ALL", "S", "A", "B", "C"];
const FAVORITES_KEY = "ktactics_favorites";

function formatRelativeTime(isoDate: string | null): string {
  if (!isoDate) return "";
  const diffMs = Date.now() - new Date(isoDate).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return "agora";
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "agora";
  if (mins < 60) return `há ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  return `há ${days}d`;
}

// Store simples em localStorage compatível com SSR/React 19
let favListeners: Array<() => void> = [];
function subscribeFavorites(cb: () => void) {
  favListeners.push(cb);
  return () => {
    favListeners = favListeners.filter((l) => l !== cb);
  };
}
function getFavoritesSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  return localStorage.getItem(FAVORITES_KEY) ?? "[]";
}
function toggleFavoriteInStorage(compKey: string) {
  if (typeof window === "undefined") return;
  try {
    const current = JSON.parse(
      localStorage.getItem(FAVORITES_KEY) ?? "[]"
    ) as string[];
    const next = current.includes(compKey)
      ? current.filter((k) => k !== compKey)
      : [...current, compKey];
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  favListeners.forEach((l) => l());
}

export function CompsView() {
  const searchParams = useSearchParams();
  const {
    data: cdragon,
    unitBestItems,
    selectedPatch,
    setSelectedPatch,
    availablePatches,
    setAvailablePatches,
  } = useCDragon();

  const [comps, setComps] = useState<CompStatsRow[]>([]);
  const [metaInfo, setMetaInfo] = useState<{
    totalMatches: number;
    lastUpdated: string | null;
  }>({ totalMatches: 0, lastUpdated: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState(() => searchParams.get("q") || "");
  const [platform, setPlatform] = useState(() => {
    const raw = searchParams.get("region")?.toLowerCase() || "global";
    return raw === "global" || isValidPlatform(raw) ? raw : "global";
  });
  const [tier, setTier] = useState<"ALL" | TierRank>(() => {
    const raw = searchParams.get("tier")?.toUpperCase();
    return raw === "S" || raw === "A" || raw === "B" || raw === "C"
      ? raw
      : "ALL";
  });
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [sort, setSort] = useState<"meta" | "avp" | "top4" | "win" | "games">(
    () => {
      const raw = searchParams.get("sort");
      return raw === "avp" ||
        raw === "top4" ||
        raw === "win" ||
        raw === "games"
        ? raw
        : "meta";
    }
  );

  // Parse inicial de componentes da URL (?c=RecurveBow:2,NeedlesslyLargeRod:1)
  const [pendingUrlComponents, setPendingUrlComponents] = useState<string | null>(
    () => searchParams.get("c")
  );
  const [selectedComponents, setSelectedComponents] = useState<
    Record<string, number>
  >({});
  const [selectedEarlyUnits, setSelectedEarlyUnits] = useState<string[]>(() => {
    const raw = searchParams.get("u");
    return raw ? raw.split(",").filter(Boolean) : [];
  });
  const [sortByMatch, setSortByMatch] = useState(true);
  const [expandedCompKey, setExpandedCompKey] = useState<string | null>(
    () => searchParams.get("comp") || null
  );
  const [boardParam, setBoardParam] = useState<string | null>(
    () => searchParams.get("board") || null
  );

  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const hasAutoScrolledRef = useRef(false);

  // Sincroniza ?patch= inicial da URL apenas uma vez na montagem
  useEffect(() => {
    const urlPatch = searchParams.get("patch");
    if (urlPatch && urlPatch !== selectedPatch) {
      setSelectedPatch(urlPatch);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Resolve ?c= assim que o CommunityDragon carregar
  if (pendingUrlComponents && cdragon) {
    const resolved: Record<string, number> = {};
    for (const token of pendingUrlComponents.split(",")) {
      const [rawId, qtyStr] = token.split(":");
      if (!rawId) continue;
      const qty = Math.min(2, Math.max(1, Number(qtyStr ?? 1) || 1));
      const norm = normalizeComponentId(rawId);
      const match = cdragon.components.find(
        (compItem) => normalizeComponentId(compItem.apiName) === norm
      );
      if (match) {
        resolved[match.apiName] = qty;
      }
    }
    setPendingUrlComponents(null);
    if (Object.keys(resolved).length > 0) {
      setSelectedComponents(resolved);
    }
  }

  const favoritesRaw = useSyncExternalStore(
    subscribeFavorites,
    getFavoritesSnapshot,
    () => "[]"
  );
  const favoriteKeys = useMemo(() => {
    try {
      return new Set(JSON.parse(favoritesRaw) as string[]);
    } catch {
      return new Set<string>();
    }
  }, [favoritesRaw]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams({
          platform,
          patch: selectedPatch,
          sort,
        });
        if (tier !== "ALL") params.set("tier", tier);

        const res = await fetch(`/api/comps?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) {
          setComps(json.comps ?? []);
          if (json.meta) setMetaInfo(json.meta);
          if (Array.isArray(json.availablePatches)) {
            setAvailablePatches(json.availablePatches);
          }
        }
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
  }, [platform, selectedPatch, tier, sort, setAvailablePatches]);

  // Sincroniza estado ativo com a URL sem recarregar a página
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (platform !== "global") params.set("region", platform);
    if (selectedPatch !== "all") params.set("patch", selectedPatch);
    if (tier !== "ALL") params.set("tier", tier);
    if (sort !== "meta") params.set("sort", sort);
    if (search.trim()) params.set("q", search.trim());
    if (expandedCompKey) params.set("comp", expandedCompKey);

    const compTokens = Object.entries(selectedComponents)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => `${normalizeComponentId(id)}:${qty}`);
    if (compTokens.length > 0) params.set("c", compTokens.join(","));

    if (selectedEarlyUnits.length > 0) {
      params.set("u", selectedEarlyUnits.join(","));
    }

    if (expandedCompKey && boardParam) {
      params.set("board", boardParam);
    }

    const qs = params.toString();
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [
    platform,
    selectedPatch,
    tier,
    sort,
    search,
    expandedCompKey,
    selectedComponents,
    selectedEarlyUnits,
    boardParam,
  ]);

  // Scroll suave automático quando a página abre com ?comp=...
  useEffect(() => {
    if (hasAutoScrolledRef.current || loading || !expandedCompKey) return;
    const targetEl = cardRefs.current[expandedCompKey];
    if (targetEl) {
      hasAutoScrolledRef.current = true;
      targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [loading, expandedCompKey, comps]);

  const handleToggleComponent = (apiName: string) => {
    setSelectedComponents((prev) => {
      const current = prev[apiName] ?? 0;
      const nextCount = current >= 2 ? 0 : current + 1;
      const next = { ...prev };
      if (nextCount === 0) {
        delete next[apiName];
      } else {
        next[apiName] = nextCount;
        setSortByMatch(true);
      }
      return next;
    });
  };

  const handleToggleEarlyUnit = (apiName: string) => {
    setSelectedEarlyUnits((prev) => {
      if (prev.includes(apiName)) {
        return prev.filter((id) => id !== apiName);
      }
      if (prev.length >= 5) return prev;
      setSortByMatch(true);
      return [...prev, apiName];
    });
  };

  const handleClearAll = () => {
    setSelectedComponents({});
    setSelectedEarlyUnits([]);
  };

  const hasHandFilters =
    Object.values(selectedComponents).some((c) => c > 0) ||
    selectedEarlyUnits.length > 0;

  const filteredComps = useMemo(() => {
    const q = normalizeText(search.trim());

    return comps
      .map((comp) => {
        if (onlyFavorites && !favoriteKeys.has(comp.comp_key)) {
          return null;
        }

        if (q) {
          const matchesName = normalizeText(comp.name).includes(q);
          const matchesUnit = comp.core_units.some((u) => {
            const champName = cdragon?.champions[u.unit_id]?.name ?? "";
            return (
              normalizeText(u.unit_id).includes(q) ||
              normalizeText(champName).includes(q)
            );
          });
          const matchesTrait = comp.core_traits.some((t) => {
            const traitName = cdragon?.traits[t.trait_id]?.name ?? "";
            return (
              normalizeText(t.trait_id).includes(q) ||
              normalizeText(traitName).includes(q)
            );
          });
          const matchesItem = comp.core_units.some((u) =>
            u.best_items.some((itemId) => {
              const itemName = resolveItem(itemId, cdragon?.items)?.name ?? "";
              return (
                normalizeText(itemId).includes(q) ||
                normalizeText(itemName).includes(q)
              );
            })
          );

          if (!matchesName && !matchesUnit && !matchesTrait && !matchesItem) {
            return null;
          }
        }

        const pivot: PivotMatchResult | null =
          hasHandFilters && cdragon
            ? evaluateCompPivot(
                comp,
                selectedComponents,
                selectedEarlyUnits,
                unitBestItems,
                cdragon
              )
            : null;

        return { comp, pivot };
      })
      .filter(
        (x): x is { comp: CompStatsRow; pivot: PivotMatchResult | null } =>
          x !== null
      )
      .sort((a, b) => {
        if (hasHandFilters && sortByMatch && a.pivot && b.pivot) {
          if (b.pivot.matchScore !== a.pivot.matchScore) {
            return b.pivot.matchScore - a.pivot.matchScore;
          }
        }
        return 0;
      });
  }, [
    comps,
    onlyFavorites,
    favoriteKeys,
    search,
    selectedComponents,
    selectedEarlyUnits,
    hasHandFilters,
    sortByMatch,
    cdragon,
    unitBestItems,
  ]);

  const relativeSync = formatRelativeTime(metaInfo.lastUpdated);

  return (
    <div className="space-y-4">
      {/* Status discreto de partidas e atualização */}
      {metaInfo.totalMatches > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3AF]">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#131420] px-3 py-1">
            <Clock className="h-3.5 w-3.5 text-[#A78BFA]" />
            <span>
              <strong className="text-[#F4F4F8]">
                {metaInfo.totalMatches.toLocaleString("pt-BR")}
              </strong>{" "}
              partidas{" "}
              {relativeSync && `• Atualizado ${relativeSync}`}
            </span>
          </div>
        </div>
      )}

      {/* Barra de controles */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar comp, campeão, trait ou item..."
            className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
            aria-label="Selecionar região"
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="global">Global (Todas)</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          {availablePatches.some((p) => /\d+\.\d+/.test(p)) && (
            <select
              value={selectedPatch}
              onChange={(e) => setSelectedPatch(e.target.value)}
              aria-label="Selecionar patch"
              className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
            >
              <option value="all">Todos os patches</option>
              {availablePatches.map((p) => (
                <option key={p} value={p}>
                  Patch {p}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
            {TIERS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTier(t)}
                className={`rounded-md px-2.5 py-1 text-xs font-bold transition-colors ${
                  tier === t
                    ? "bg-[#8B5CF6] text-white shadow-sm shadow-[#8B5CF6]/30"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {t === "ALL" ? "Todos" : t}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setOnlyFavorites((v) => !v)}
            aria-label="Filtrar composições favoritas"
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-bold transition-colors ${
              onlyFavorites
                ? "border-amber-400/50 bg-amber-500/15 text-amber-300"
                : "border-white/[0.08] bg-[#0A0A10] text-[#9CA3AF] hover:text-[#F4F4F8]"
            }`}
          >
            <Star
              className={`h-3.5 w-3.5 ${onlyFavorites ? "fill-amber-300" : ""}`}
            />
            <span>Favoritas</span>
          </button>

          <select
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as "meta" | "avp" | "top4" | "win" | "games"
              )
            }
            aria-label="Ordenar composições"
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="meta">Ordenar: Tier / Meta</option>
            <option value="avp">Ordenar: Menor AVP</option>
            <option value="games">Ordenar: Mais Jogadas</option>
            <option value="top4">Ordenar: Maior Top 4%</option>
            <option value="win">Ordenar: Maior Win%</option>
          </select>
        </div>
      </div>

      {/* Assistente de Abertura / Pivot */}
      <HandBuilderBar
        selectedComponents={selectedComponents}
        selectedEarlyUnits={selectedEarlyUnits}
        sortByMatch={sortByMatch}
        onToggleComponent={handleToggleComponent}
        onToggleEarlyUnit={handleToggleEarlyUnit}
        onToggleSortByMatch={setSortByMatch}
        onClearAll={handleClearAll}
      />

      {/* Lista de Comps */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-32 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          <p className="font-semibold">Erro ao carregar composições</p>
          <p className="mt-1 text-rose-300/80">{error}</p>
        </div>
      ) : filteredComps.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center">
          <p className="text-base font-semibold text-[#F4F4F8]">
            Nenhuma composição encontrada
          </p>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            {comps.length === 0
              ? "Ainda não há partidas sincronizadas para esta região. Use a aba Sync para coletar dados da Riot API."
              : onlyFavorites
              ? "Você ainda não favoritou nenhuma composição correspondente a estes filtros."
              : "Tente ajustar os filtros de busca ou tier."}
          </p>
          {comps.length === 0 && (
            <Link
              href="/sync"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-bold text-white hover:bg-[#A78BFA] transition-colors"
            >
              <RefreshCw className="h-4 w-4" />
              Ir para Painel de Sync
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredComps.map(({ comp, pivot }) => {
            const key = comp.comp_key;
            const isExpanded = expandedCompKey === key;
            return (
              <CompCard
                key={`${comp.comp_key}-${comp.platform}`}
                comp={comp}
                expanded={isExpanded}
                hasHandFilters={hasHandFilters}
                pivot={pivot}
                dimmed={hasHandFilters && (pivot?.matchScore ?? 0) === 0}
                isFavorite={favoriteKeys.has(comp.comp_key)}
                onToggleFavorite={() => toggleFavoriteInStorage(comp.comp_key)}
                initialBoardParam={isExpanded ? boardParam : null}
                onBoardChange={(serialized) => setBoardParam(serialized)}
                cardRef={(el) => {
                  cardRefs.current[key] = el;
                }}
                onToggleExpand={() => {
                  setBoardParam(null);
                  setExpandedCompKey((prev) => (prev === key ? null : key));
                }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
