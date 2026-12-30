"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Flame,
  Loader2,
  Search,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import {
  getAvpTextClass,
  getCostFrameClass,
  normalizeText,
  resolveItem,
} from "@/lib/cdragon/assets";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";
import { ItemIconWithTooltip } from "@/components/ui/ItemTooltip";

interface TrendItem {
  id: string;
  games: number;
  currentAvp: number;
  previousAvp: number;
  avpDelta: number;
  currentPickRate: number;
  previousPickRate: number;
  pickRateDelta: number;
  sparkline: number[];
}

function AvpSparkline({
  points,
  positive,
}: {
  points: number[];
  positive: boolean;
}) {
  if (points.length < 2) return null;
  const w = 88;
  const h = 26;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const range = Math.max(0.1, max - min);

  // Em TFT, AVP menor é melhor (fica no topo do gráfico)
  const coords = points
    .map((val, idx) => {
      const x = (idx / (points.length - 1)) * (w - 6) + 3;
      const y = ((val - min) / range) * (h - 8) + 4;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const stroke = positive ? "#34D399" : "#FB7185";

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="overflow-visible">
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}

export function TrendsView() {
  const { data: cdragon, selectedPlatform, selectedPatch } = useCDragon();
  const [scope, setScope] = useState<"units" | "traits" | "items">("units");
  const [windowLabel, setWindowLabel] = useState("");
  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"delta_avp" | "delta_pick" | "avp" | "games">(
    "delta_avp"
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const res = await fetch(
          `/api/stats/trends?region=${encodeURIComponent(
            selectedPlatform
          )}&patch=${encodeURIComponent(selectedPatch)}&scope=${scope}`
        );
        if (res.ok) {
          const json = await res.json();
          if (!cancelled) {
            setWindowLabel(json.windowLabel ?? "");
            setTrends(json.trends ?? []);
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
  }, [selectedPlatform, selectedPatch, scope]);

  const getDisplayName = useCallback(
    (id: string) => {
      if (scope === "units") {
        return cdragon?.champions[id]?.name ?? id;
      }
      if (scope === "items") {
        return resolveItem(id, cdragon?.items)?.name ?? id;
      }
      const [traitId, numUnits] = id.split("__");
      const trName = cdragon?.traits[traitId]?.name ?? traitId;
      return `${numUnits} ${trName}`;
    },
    [scope, cdragon]
  );

  const bestRise = useMemo(() => {
    if (trends.length === 0) return null;
    return [...trends].sort((a, b) => a.avpDelta - b.avpDelta)[0];
  }, [trends]);

  const mostHype = useMemo(() => {
    if (trends.length === 0) return null;
    return [...trends].sort((a, b) => b.pickRateDelta - a.pickRateDelta)[0];
  }, [trends]);

  const worstDrop = useMemo(() => {
    if (trends.length === 0) return null;
    return [...trends].sort((a, b) => b.avpDelta - a.avpDelta)[0];
  }, [trends]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    const list = trends.filter((t) => {
      if (!q) return true;
      return (
        normalizeText(getDisplayName(t.id)).includes(q) ||
        normalizeText(t.id).includes(q)
      );
    });

    list.sort((a, b) => {
      if (sort === "delta_pick") return b.pickRateDelta - a.pickRateDelta;
      if (sort === "avp") return a.currentAvp - b.currentAvp;
      if (sort === "games") return b.games - a.games;
      return a.avpDelta - b.avpDelta;
    });
    return list;
  }, [trends, search, sort, getDisplayName]);

  const renderEntityBadge = (id: string) => {
    if (scope === "units") {
      const champ = cdragon?.champions[id];
      const cost = champ?.cost ?? 1;
      return (
        <div className="flex items-center gap-2.5">
          <ChampionTooltip unitId={id}>
            <div className={`h-8 w-8 rounded-md ${getCostFrameClass(cost)}`}>
              <div className="h-full w-full overflow-hidden rounded-[4px] bg-[#0A0A10]">
                {champ?.icon && (
                  <img
                    src={champ.icon}
                    alt={champ.name}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            </div>
          </ChampionTooltip>
          <span className="font-semibold text-[#F4F4F8]">
            {champ?.name ?? id}
          </span>
        </div>
      );
    }

    if (scope === "items") {
      const info = resolveItem(id, cdragon?.items);
      return (
        <div className="flex items-center gap-2.5">
          <ItemIconWithTooltip itemId={id} size={28} />
          <span className="font-semibold text-[#F4F4F8]">
            {info?.name ?? id}
          </span>
        </div>
      );
    }

    const [traitId, numUnits] = id.split("__");
    const tr = cdragon?.traits[traitId];
    return (
      <div className="flex items-center gap-2">
        {tr?.icon && (
          <img
            src={tr.icon}
            alt={tr.name}
            className="h-5 w-5 object-contain"
          />
        )}
        <span className="font-semibold text-[#F4F4F8]">
          {numUnits} {tr?.name ?? traitId}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#F4F4F8]">
          Tendências do Meta
        </h1>
        <p className="mt-1 text-sm text-[#9CA3AF]">
          {windowLabel ||
            "Acompanhe o que está subindo e caindo no meta em tempo real."}
        </p>
      </div>

      {/* 3 Cards de Destaque (com skeleton enquanto carrega) */}
      {loading ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 rounded-xl border border-[#8B5CF6]/35 bg-[#131420] px-4 py-3 text-xs font-semibold text-[#C4B5FD]">
            <Loader2 className="h-4 w-4 animate-spin text-[#A78BFA]" />
            <span>Calculando tendências do meta...</span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-white/[0.08] bg-[#1A1B2E]"
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/30 bg-[#131420] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-emerald-400">
              <TrendingUp className="h-4 w-4" />
              Em Alta (Melhor Δ AVP)
            </div>
            {bestRise ? (
              <div className="mt-3 flex items-center justify-between gap-2">
                {renderEntityBadge(bestRise.id)}
                <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-xs font-extrabold text-emerald-400">
                  {bestRise.avpDelta.toFixed(2)} AVP
                </span>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#6B7280]">Sem dados</p>
            )}
          </div>

          <div className="rounded-xl border border-[#8B5CF6]/40 bg-[#131420] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-[#C4B5FD]">
              <Flame className="h-4 w-4 text-[#A78BFA]" />
              Mais Hype (Maior Δ Pick Rate)
            </div>
            {mostHype ? (
              <div className="mt-3 flex items-center justify-between gap-2">
                {renderEntityBadge(mostHype.id)}
                <span className="rounded-md bg-[#8B5CF6]/20 px-2 py-1 text-xs font-extrabold text-[#C4B5FD]">
                  +{mostHype.pickRateDelta.toFixed(1)}% Pick
                </span>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#6B7280]">Sem dados</p>
            )}
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-[#131420] p-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase text-rose-400">
              <TrendingDown className="h-4 w-4" />
              Em Queda (Pior Δ AVP)
            </div>
            {worstDrop ? (
              <div className="mt-3 flex items-center justify-between gap-2">
                {renderEntityBadge(worstDrop.id)}
                <span className="rounded-md bg-rose-500/15 px-2 py-1 text-xs font-extrabold text-rose-400">
                  +{worstDrop.avpDelta.toFixed(2)} AVP
                </span>
              </div>
            ) : (
              <p className="mt-3 text-xs text-[#6B7280]">Sem dados</p>
            )}
          </div>
        </div>
      )}

      {/* Controles */}
      <div className="flex flex-col gap-3 rounded-xl border border-white/[0.08] bg-[#131420] p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar..."
            className="w-full rounded-lg border border-white/[0.08] bg-[#0A0A10] py-2 pl-9 pr-3 text-sm text-[#F4F4F8] placeholder:text-[#6B7280] focus:border-[#8B5CF6] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0A0A10] p-0.5">
            {(
              [
                { id: "units", label: "Unidades" },
                { id: "traits", label: "Sinergias" },
                { id: "items", label: "Itens" },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScope(s.id)}
                className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                  scope === s.id
                    ? "bg-[#8B5CF6] text-white"
                    : "text-[#9CA3AF] hover:text-[#F4F4F8]"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <select
            value={sort}
            onChange={(e) =>
              setSort(
                e.target.value as "delta_avp" | "delta_pick" | "avp" | "games"
              )
            }
            className="rounded-lg border border-white/[0.08] bg-[#0A0A10] px-3 py-2 text-sm text-[#F4F4F8] focus:border-[#8B5CF6] focus:outline-none"
          >
            <option value="delta_avp">Ordenar: Melhor Δ AVP</option>
            <option value="delta_pick">Ordenar: Maior Δ Pick Rate</option>
            <option value="avp">Ordenar: AVP Atual</option>
            <option value="games">Ordenar: Mais Jogos</option>
          </select>
        </div>
      </div>

      {/* Tabela de Tendências */}
      {loading ? (
        <div className="h-64 animate-pulse rounded-xl border border-white/[0.08] bg-[#131420]" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-10 text-center text-sm text-[#9CA3AF]">
          Nenhuma tendência encontrada para os filtros selecionados.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/[0.08] bg-[#131420]">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-white/[0.08] bg-[#0D0E17] text-xs uppercase text-[#9CA3AF]">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">AVP Atual</th>
                <th className="px-4 py-3">Δ AVP</th>
                <th className="px-4 py-3">Pick Rate</th>
                <th className="px-4 py-3">Δ Pick Rate</th>
                <th className="px-4 py-3">Curva AVP</th>
                <th className="px-4 py-3">Jogos</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((t) => {
                const avpImproved = t.avpDelta <= 0;
                const pickUp = t.pickRateDelta >= 0;
                return (
                  <tr
                    key={t.id}
                    className="hover:bg-[#191B2B] transition-colors"
                  >
                    <td className="px-4 py-3">{renderEntityBadge(t.id)}</td>
                    <td
                      className={`px-4 py-3 font-extrabold ${getAvpTextClass(
                        t.currentAvp
                      )}`}
                    >
                      {t.currentAvp.toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-0.5 rounded px-2 py-0.5 text-xs font-bold ${
                          avpImproved
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-rose-500/15 text-rose-400"
                        }`}
                      >
                        {avpImproved ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        )}
                        {t.avpDelta > 0
                          ? `+${t.avpDelta.toFixed(2)}`
                          : t.avpDelta.toFixed(2)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-[#F4F4F8]">
                      {t.currentPickRate.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`text-xs font-bold ${
                          pickUp ? "text-[#C4B5FD]" : "text-[#9CA3AF]"
                        }`}
                      >
                        {t.pickRateDelta > 0
                          ? `+${t.pickRateDelta.toFixed(1)}%`
                          : `${t.pickRateDelta.toFixed(1)}%`}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <AvpSparkline
                        points={t.sparkline}
                        positive={avpImproved}
                      />
                    </td>
                    <td className="px-4 py-3 text-[#9CA3AF]">{t.games}</td>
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
