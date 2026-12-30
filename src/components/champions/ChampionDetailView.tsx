"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Link2,
  RefreshCw,
} from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  getCostFrameClass,
  getCostGlowClass,
  getCostSpinClass,
  resolveItem,
} from "@/lib/cdragon/assets";
import { isValidPlatform } from "@/lib/riot/regions";
import type { TierRank } from "@/types/tft";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";
import { TierBadge } from "@/components/ui/TierBadge";

interface ChampionDetailResponse {
  championId: string;
  availablePatches: string[];
  summary: {
    games: number;
    avgPlacement: number;
    top4Rate: number;
    winRate: number;
    pickRate: number;
    avgStars: number;
    threeStarRate: number;
    placementDistribution: number[];
  };
  byStars: Array<{
    stars: number;
    games: number;
    avgPlacement: number;
    top4Rate: number;
    winRate: number;
  }>;
  bestItems: Array<{
    itemId: string;
    games: number;
    avgPlacement: number;
    delta: number;
    top4Rate: number;
    lowSample?: boolean;
  }>;
  bestTrios: Array<{
    items: string[];
    games: number;
    avgPlacement: number;
    delta: number;
    top4Rate: number;
    isPair?: boolean;
    lowSample?: boolean;
  }>;
  bestPartners: Array<{
    characterId: string;
    games: number;
    avgPlacement: number;
    delta: number;
    top4Rate: number;
    lowSample?: boolean;
  }>;
  bestTraits: Array<{
    traitId: string;
    numUnits: number;
    style: number;
    games: number;
    avgPlacement: number;
    delta: number;
  }>;
  comps: Array<{
    comp_key: string;
    name: string;
    tier: TierRank;
    platform: string;
    avg_placement: number;
    top4_rate: number;
    games_played: number;
    role: "core" | "flex" | "cap";
    carries: string[];
  }>;
}

function formatDelta(delta: number): { text: string; cls: string } {
  if (delta < 0) {
    return {
      text: delta.toFixed(2),
      cls: "text-emerald-400",
    };
  }
  if (delta > 0) {
    return {
      text: `+${delta.toFixed(2)}`,
      cls: "text-rose-400",
    };
  }
  return { text: "0.00", cls: "text-[#9CA3AF]" };
}

export function ChampionDetailView({ championId }: { championId: string }) {
  const searchParams = useSearchParams();
  const {
    data: cdragon,
    selectedPlatform,
    setSelectedPlatform,
    selectedPatch,
    setSelectedPatch,
    setAvailablePatches,
  } = useCDragon();

  const [detail, setDetail] = useState<ChampionDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [itemSort, setItemSort] = useState<"delta" | "games">("delta");
  const [buildSort, setBuildSort] = useState<"delta" | "games">("delta");
  const [partnerSort, setPartnerSort] = useState<"delta" | "games">("delta");
  const [linkCopied, setLinkCopied] = useState(false);

  // Sincroniza ?region= e ?patch= iniciais da URL uma vez na montagem (validando região)
  useEffect(() => {
    const r = searchParams.get("region")?.toLowerCase();
    const p = searchParams.get("patch");
    if (r) {
      if (r === "global" || isValidPlatform(r)) {
        if (r !== selectedPlatform) setSelectedPlatform(r);
      } else {
        setSelectedPlatform("global");
      }
    }
    if (p && p !== selectedPatch) setSelectedPatch(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sincroniza URL atual sem recarregar
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams();
    if (selectedPlatform !== "global") params.set("region", selectedPlatform);
    if (selectedPatch !== "all") params.set("patch", selectedPatch);
    const qs = params.toString();
    const nextUrl = qs
      ? `${window.location.pathname}?${qs}`
      : window.location.pathname;
    window.history.replaceState(null, "", nextUrl);
  }, [selectedPlatform, selectedPatch]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setIsLoading(true);
        setNotFound(false);
        setError(null);
        const params = new URLSearchParams({
          region: selectedPlatform,
          patch: selectedPatch,
        });
        const res = await fetch(
          `/api/stats/champion/${encodeURIComponent(
            championId
          )}?${params.toString()}`
        );
        const json = await res.json();
        if (res.status === 404 || json.notFound) {
          if (!cancelled) setNotFound(true);
          return;
        }
        if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
        if (!cancelled) {
          setDetail(json as ChampionDetailResponse);
          if (Array.isArray(json.availablePatches)) {
            setAvailablePatches(json.availablePatches);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Erro ao carregar perfil do campeão."
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [championId, selectedPlatform, selectedPatch, setAvailablePatches]);

  const champ = cdragon?.champions[championId];
  const cost = champ?.cost ?? 1;
  const spinClass = getCostSpinClass(cost, true);
  const glowClass = getCostGlowClass(cost);
  const displayName =
    champ?.name ?? championId.replace(/^DA_|^TFT\d+_/gi, "");

  const sortedItems = useMemo(() => {
    const list = detail?.bestItems ?? [];
    return [...list].sort((a, b) =>
      itemSort === "delta"
        ? a.delta - b.delta || b.games - a.games
        : b.games - a.games || a.delta - b.delta
    );
  }, [detail?.bestItems, itemSort]);

  const sortedBuilds = useMemo(() => {
    const list = detail?.bestTrios ?? [];
    return [...list].sort((a, b) =>
      buildSort === "delta"
        ? a.delta - b.delta || b.games - a.games
        : b.games - a.games || a.delta - b.delta
    );
  }, [detail?.bestTrios, buildSort]);

  const sortedPartners = useMemo(() => {
    const list = detail?.bestPartners ?? [];
    return [...list].sort((a, b) =>
      partnerSort === "delta"
        ? a.delta - b.delta || b.games - a.games
        : b.games - a.games || a.delta - b.delta
    );
  }, [detail?.bestPartners, partnerSort]);

  const isUnknownChampion = notFound || (Boolean(cdragon) && !champ);

  const maxDist = useMemo(() => {
    const dist = detail?.summary.placementDistribution ?? [];
    return Math.max(1, ...dist);
  }, [detail?.summary.placementDistribution]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  if (isUnknownChampion) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/stats/units"
            className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#131420] px-3 py-2 text-xs font-semibold text-[#D1D5DB] hover:border-[#8B5CF6]/45 hover:text-[#C4B5FD] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar para Unidades
          </Link>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#131420] p-12 text-center">
          <h1 className="text-xl font-extrabold text-[#F4F4F8]">
            Campeão não encontrado
          </h1>
          <p className="mt-2 text-sm text-[#9CA3AF]">
            O identificador <code className="font-mono text-[#C4B5FD]">{championId}</code> não pertence ao Set atual.
          </p>
          <Link
            href="/stats/units"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#8B5CF6] px-4 py-2 text-sm font-bold text-white hover:bg-[#A78BFA] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar para Unidades
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Barra Superior (Região e Patch controlados globalmente na Navbar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/stats/units"
          className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#131420] px-3 py-2 text-xs font-semibold text-[#D1D5DB] hover:border-[#8B5CF6]/45 hover:text-[#C4B5FD] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para Unidades
        </Link>

        <button
          type="button"
          onClick={handleCopyLink}
          aria-label="Copiar link do campeão"
          title="Copiar link"
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#131420] px-3 py-1.5 text-xs font-semibold text-[#D1D5DB] hover:border-[#8B5CF6]/45 hover:text-[#C4B5FD] transition-colors"
        >
          {linkCopied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-400">Link copiado!</span>
            </>
          ) : (
            <>
              <Link2 className="h-3.5 w-3.5" />
              <span>Copiar Link</span>
            </>
          )}
        </button>
      </div>

      {/* Hero Card do Campeão */}
      <div className="rounded-2xl border border-[#8B5CF6]/30 bg-gradient-to-br from-[#1B1630] via-[#131420] to-[#0D0E17] p-5 sm:p-6">
        <div className="flex flex-col gap-5 md:flex-row md:items-start">
          {/* Avatar Hexagonal 3 Camadas */}
          <div className={`relative mx-auto h-28 w-28 shrink-0 md:mx-0 ${glowClass}`}>
            <div className={`tft-hex h-28 w-28 !p-[4px] ${spinClass}`}>
              <div className="tft-hex h-full w-full overflow-hidden bg-[#0A0A10]">
                {champ?.icon ? (
                  <img
                    src={champ.icon}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-2xl font-bold text-[#9CA3AF]">
                    {displayName.slice(0, 2)}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Info + Habilidade + Atributos */}
          <div className="min-w-0 flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
                {displayName}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                  cost >= 6
                    ? "bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300 text-slate-950"
                    : cost === 5
                    ? "border border-amber-400/50 bg-amber-500/15 text-amber-300"
                    : cost === 4
                    ? "border border-purple-400/50 bg-purple-500/15 text-purple-300"
                    : "border border-white/[0.12] bg-[#0A0A10] text-[#D1D5DB]"
                }`}
              >
                Custo {cost}
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {(champ?.traits ?? []).map((tName) => {
                  const traitObj = Object.values(cdragon?.traits ?? {}).find(
                    (tr) => tr.name.toLowerCase() === tName.toLowerCase()
                  );
                  return (
                    <span
                      key={tName}
                      className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-[#0A0A10]/85 px-2 py-0.5 text-xs font-medium text-[#D1D5DB]"
                    >
                      {traitObj?.icon && (
                        <img
                          src={traitObj.icon}
                          alt={tName}
                          className="h-3.5 w-3.5 object-contain"
                        />
                      )}
                      {tName}
                    </span>
                  );
                })}
              </div>
            </div>

            {champ?.ability?.name && (
              <div className="rounded-xl border border-white/[0.08] bg-[#0A0A10]/70 p-3">
                <div className="text-xs font-bold text-[#C4B5FD]">
                  {champ.ability.name}
                </div>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#D1D5DB]">
                  {champ.ability.formattedDesc || champ.ability.desc}
                </p>
              </div>
            )}

            {/* Mini-barra de atributos base */}
            {champ?.stats && (
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#9CA3AF]">
                {typeof champ.stats.hp === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    Vida <strong className="text-[#F4F4F8]">{Math.round(champ.stats.hp)}</strong>
                  </span>
                )}
                {typeof champ.stats.mana === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    Mana{" "}
                    <strong className="text-sky-300">
                      {Math.round(champ.stats.initialMana ?? 0)}/{Math.round(champ.stats.mana)}
                    </strong>
                  </span>
                )}
                {typeof champ.stats.damage === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    Dano <strong className="text-[#F4F4F8]">{Math.round(champ.stats.damage)}</strong>
                  </span>
                )}
                {typeof champ.stats.attackSpeed === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    Vel. Ataque{" "}
                    <strong className="text-[#F4F4F8]">
                      {champ.stats.attackSpeed.toFixed(2)}
                    </strong>
                  </span>
                )}
                {typeof champ.stats.armor === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    Armadura <strong className="text-[#F4F4F8]">{Math.round(champ.stats.armor)}</strong>
                  </span>
                )}
                {typeof champ.stats.magicResist === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    RM <strong className="text-[#F4F4F8]">{Math.round(champ.stats.magicResist)}</strong>
                  </span>
                )}
                {typeof champ.stats.range === "number" && (
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5">
                    Alcance <strong className="text-[#F4F4F8]">{champ.stats.range}</strong>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Estado de Loading Real */}
      {isLoading ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-xl border border-[#8B5CF6]/30 bg-[#131420] px-4 py-3 text-xs font-semibold text-[#C4B5FD]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#8B5CF6]" />
            Calculando estatísticas detalhadas do campeão...
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]"
              />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]"
              />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-6 text-center text-sm text-rose-200">
          {error}
        </div>
      ) : detail && detail.summary.games === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center text-sm text-[#9CA3AF]">
          Nenhuma partida encontrada para <strong>{displayName}</strong> nesta região/patch.
        </div>
      ) : detail ? (
        <>
          {/* Faixa de KPIs + Distribuição + Estrelas */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* 4 KPI Cards */}
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                    Jogos
                  </span>
                  {detail.summary.games < 100 && (
                    <span
                      title="Menos de 100 jogos nesta região/patch — os números podem variar"
                      className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300"
                    >
                      Amostra baixa
                    </span>
                  )}
                </div>
                <div className="mt-1 text-2xl font-extrabold text-[#F4F4F8]">
                  {detail.summary.games.toLocaleString("pt-BR")}
                </div>
                <div className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Pick Rate: {detail.summary.pickRate.toFixed(1)}%
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  AVP
                </span>
                <div
                  className={`mt-1 text-2xl font-extrabold ${getAvpTextClass(
                    detail.summary.avgPlacement
                  )}`}
                >
                  {detail.summary.avgPlacement.toFixed(2)}
                </div>
                <div className="mt-0.5 text-[11px] text-[#9CA3AF]">
                  Estrelas médias: {detail.summary.avgStars.toFixed(2)}★
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Top 4%
                </span>
                <div className="mt-1 text-2xl font-extrabold text-emerald-300">
                  {detail.summary.top4Rate.toFixed(1)}%
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Win% / 3★
                </span>
                <div className="mt-1 text-2xl font-extrabold text-[#C4B5FD]">
                  {detail.summary.winRate.toFixed(1)}%
                </div>
                <div className="mt-0.5 text-[11px] font-semibold text-amber-300">
                  Taxa 3★: {detail.summary.threeStarRate.toFixed(1)}%
                </div>
              </div>
            </div>

            {/* Distribuição de Colocações (1º ao 8º) */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:col-span-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                Distribuição de Colocações (1º – 8º)
              </h3>
              <div className="flex h-28 items-end gap-2">
                {detail.summary.placementDistribution.map((count, idx) => {
                  const pct = Math.round((count / maxDist) * 100);
                  const place = idx + 1;
                  const barCls =
                    place === 1
                      ? "bg-amber-400"
                      : place <= 4
                      ? "bg-emerald-400/85"
                      : "bg-[#8B5CF6]/45";
                  return (
                    <div
                      key={place}
                      className="flex flex-1 flex-col items-center gap-1"
                      title={`${place}º lugar: ${count} jogos`}
                    >
                      <span className="text-[10px] font-semibold text-[#9CA3AF]">
                        {count}
                      </span>
                      <div className="flex h-16 w-full items-end rounded bg-[#0A0A10] p-0.5">
                        <div
                          className={`w-full rounded-sm ${barCls}`}
                          style={{ height: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                      <span className="text-[10px] font-bold text-[#D1D5DB]">
                        {place}º
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Desempenho por Estrela */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:col-span-3">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                Desempenho por Estrela
              </h3>
              <div className="space-y-2">
                {detail.byStars.map((row) => (
                  <div
                    key={row.stars}
                    className="flex items-center justify-between rounded-lg border border-white/[0.06] bg-[#0A0A10] px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-amber-300">
                      {"★".repeat(row.stars)}
                    </span>
                    {row.games > 0 ? (
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-extrabold ${getAvpTextClass(
                            row.avgPlacement
                          )}`}
                        >
                          {row.avgPlacement.toFixed(2)}
                        </span>
                        <span className="text-[#D1D5DB]">
                          {row.top4Rate.toFixed(0)}%
                        </span>
                        <span className="text-[#6B7280]">{row.games}j</span>
                      </div>
                    ) : (
                      <span className="text-[#6B7280]">—</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Grid de Estatísticas (2 colunas no desktop) */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* 1. Melhores Itens */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Melhores Itens
                </h3>
                <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setItemSort("delta")}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      itemSort === "delta"
                        ? "bg-[#8B5CF6] text-white"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    Δ AVP
                  </button>
                  <button
                    type="button"
                    onClick={() => setItemSort("games")}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      itemSort === "games"
                        ? "bg-[#8B5CF6] text-white"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    Jogos
                  </button>
                </div>
              </div>

              {sortedItems.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/[0.08] text-[10px] uppercase text-[#9CA3AF]">
                      <tr>
                        <th className="py-2 pr-2">Item</th>
                        <th className="px-2 py-2">AVP</th>
                        <th className="px-2 py-2">Δ AVP</th>
                        <th className="py-2 pl-2 text-right">Jogos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {sortedItems.map((it) => {
                        const info = resolveItem(it.itemId, cdragon?.items);
                        const d = formatDelta(it.delta);
                        return (
                          <tr key={it.itemId} className="hover:bg-[#191B2B]">
                            <td className="py-2 pr-2">
                              <div className="flex items-center gap-2">
                                <ItemIconWithTooltip itemId={it.itemId} size={22} />
                                <span className="truncate font-medium text-[#F4F4F8]">
                                  {info?.name ?? it.itemId}
                                </span>
                              </div>
                            </td>
                            <td
                              className={`px-2 py-2 font-bold ${getAvpTextClass(
                                it.avgPlacement
                              )}`}
                            >
                              {it.avgPlacement.toFixed(2)}
                            </td>
                            <td className={`px-2 py-2 font-bold ${d.cls}`}>
                              {d.text}
                            </td>
                            <td className="py-2 pl-2 text-right text-[#9CA3AF]">
                              <div className="inline-flex items-center gap-1.5">
                                {it.lowSample && (
                                  <span
                                    title="Menos de 10 jogos registrados"
                                    className="rounded border border-amber-500/35 bg-amber-500/10 px-1 py-0.5 text-[9px] font-semibold text-amber-300"
                                  >
                                    Baixa
                                  </span>
                                )}
                                <span>{it.games}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  Sem dados suficientes de itens.
                </p>
              )}
            </div>

            {/* 2. Melhores Builds (Trios) */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Melhores Builds (Trios de Itens)
                </h3>
                <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setBuildSort("delta")}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      buildSort === "delta"
                        ? "bg-[#8B5CF6] text-white"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    Δ AVP
                  </button>
                  <button
                    type="button"
                    onClick={() => setBuildSort("games")}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      buildSort === "games"
                        ? "bg-[#8B5CF6] text-white"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    Jogos
                  </button>
                </div>
              </div>
              {sortedBuilds.length > 0 ? (
                <div className="space-y-2">
                  {sortedBuilds.map((b, idx) => {
                    const d = formatDelta(b.delta);
                    return (
                      <div
                        key={`${b.items.join("-")}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0A0A10] px-3 py-2"
                      >
                        <div className="flex items-center gap-1.5">
                          {b.items.map((itemId, i) => (
                            <ItemIconWithTooltip
                              key={`${itemId}-${i}`}
                              itemId={itemId}
                              size={24}
                            />
                          ))}
                          {b.isPair && (
                            <span className="ml-1 rounded border border-white/[0.1] px-1.5 py-0.5 text-[10px] text-[#9CA3AF]">
                              Par
                            </span>
                          )}
                          {b.lowSample && (
                            <span
                              title="Menos de 10 jogos registrados"
                              className="ml-1 rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300"
                            >
                              Amostra baixa
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span
                            className={`font-extrabold ${getAvpTextClass(
                              b.avgPlacement
                            )}`}
                          >
                            {b.avgPlacement.toFixed(2)}
                          </span>
                          <span className={`font-bold ${d.cls}`}>{d.text}</span>
                          <span className="text-[#D1D5DB]">
                            {b.top4Rate.toFixed(0)}%
                          </span>
                          <span className="text-[#6B7280]">{b.games}j</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  Sem builds completas suficientes (mín. 5 jogos) para este campeão.
                </p>
              )}
            </div>

            {/* 3. Melhores Parceiros */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Melhores Parceiros
                </h3>
                <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPartnerSort("delta")}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      partnerSort === "delta"
                        ? "bg-[#8B5CF6] text-white"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    Δ AVP
                  </button>
                  <button
                    type="button"
                    onClick={() => setPartnerSort("games")}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      partnerSort === "games"
                        ? "bg-[#8B5CF6] text-white"
                        : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                    }`}
                  >
                    Jogos
                  </button>
                </div>
              </div>
              {sortedPartners.length > 0 ? (
                <div className="space-y-1.5">
                  {sortedPartners.map((p) => {
                    const pChamp = cdragon?.champions[p.characterId];
                    const pCost = pChamp?.cost ?? 1;
                    const d = formatDelta(p.delta);
                    const href = `/champions/${encodeURIComponent(
                      p.characterId
                    )}?region=${encodeURIComponent(
                      selectedPlatform
                    )}&patch=${encodeURIComponent(selectedPatch)}`;
                    return (
                      <Link
                        key={p.characterId}
                        href={href}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0A0A10] px-3 py-2 hover:border-[#8B5CF6]/45 hover:bg-[#191B2B] transition-colors"
                      >
                        <div className="flex items-center gap-2.5">
                          <ChampionTooltip unitId={p.characterId}>
                            <div
                              className={`h-8 w-8 rounded-md ${getCostFrameClass(
                                pCost
                              )}`}
                            >
                              <div className="h-full w-full overflow-hidden rounded-[4px] bg-[#131420]">
                                {pChamp?.icon && (
                                  <img
                                    src={pChamp.icon}
                                    alt={pChamp.name}
                                    className="h-full w-full object-cover"
                                  />
                                )}
                              </div>
                            </div>
                          </ChampionTooltip>
                          <span className="text-xs font-semibold text-[#F4F4F8] group-hover:text-[#C4B5FD]">
                            {pChamp?.name ?? p.characterId}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span
                            className={`font-bold ${getAvpTextClass(
                              p.avgPlacement
                            )}`}
                          >
                            {p.avgPlacement.toFixed(2)}
                          </span>
                          <span className={`font-bold ${d.cls}`}>{d.text}</span>
                          <span className="text-[#6B7280]">{p.games}j</span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] group-hover:text-[#A78BFA]" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  Sem dados suficientes de parceiros.
                </p>
              )}
            </div>

            {/* 4. Composições com o Campeão */}
            <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                Composições com {displayName}
              </h3>
              {detail.comps.length > 0 ? (
                <div className="space-y-2">
                  {detail.comps.map((c) => {
                    const compHref = `/?comp=${encodeURIComponent(
                      c.comp_key
                    )}&region=${encodeURIComponent(
                      selectedPlatform
                    )}&patch=${encodeURIComponent(selectedPatch)}`;
                    return (
                      <Link
                        key={c.comp_key}
                        href={compHref}
                        className="group flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#0A0A10] px-3 py-2.5 hover:border-[#8B5CF6]/45 hover:bg-[#191B2B] transition-colors"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TierBadge tier={c.tier} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-xs font-bold text-[#F4F4F8] group-hover:text-[#C4B5FD]">
                                {c.name}
                              </span>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                  c.role === "cap"
                                    ? "border border-amber-400/40 bg-amber-500/15 text-amber-300"
                                    : c.role === "core"
                                    ? "bg-[#8B5CF6]/20 text-[#C4B5FD]"
                                    : "bg-white/[0.06] text-[#9CA3AF]"
                                }`}
                              >
                                {c.role}
                              </span>
                            </div>
                            <div className="mt-1 flex items-center gap-1">
                              {c.carries.map((cid) => {
                                const cc = cdragon?.champions[cid];
                                return (
                                  <div
                                    key={cid}
                                    className={`h-5 w-5 rounded ${getCostFrameClass(
                                      cc?.cost ?? 4
                                    )}`}
                                  >
                                    <div className="h-full w-full overflow-hidden rounded-[2px] bg-[#131420]">
                                      {cc?.icon && (
                                        <img
                                          src={cc.icon}
                                          alt={cc.name}
                                          className="h-full w-full object-cover"
                                        />
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          <span
                            className={`font-extrabold ${getAvpTextClass(
                              Number(c.avg_placement)
                            )}`}
                          >
                            {Number(c.avg_placement).toFixed(2)}
                          </span>
                          <span className="text-[#D1D5DB]">
                            {Number(c.top4_rate).toFixed(1)}%
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-[#6B7280] group-hover:text-[#A78BFA]" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#6B7280]">
                  Nenhuma composição agregada com este campeão na região/patch selecionado.
                </p>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
