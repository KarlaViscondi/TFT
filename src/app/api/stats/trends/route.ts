import { NextResponse } from "next/server";
import { resolveItem } from "@/lib/cdragon/assets";
import { getCDragonData } from "@/lib/cdragon/cache";
import { loadMatchesForRegion, type LoadedMatchRow } from "@/lib/stats/matchLoader";
import type { CDragonSetData } from "@/types/tft";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface EntityBucketStat {
  games: number;
  sum: number;
}

function collectScopeCounts(
  matches: LoadedMatchRow[],
  scope: "units" | "traits" | "items",
  cdragon: CDragonSetData
): { totalBoards: number; map: Map<string, EntityBucketStat> } {
  const map = new Map<string, EntityBucketStat>();
  let totalBoards = 0;

  for (const m of matches) {
    for (const p of m.participants ?? []) {
      totalBoards += 1;
      const pl = p.placement;

      if (scope === "units") {
        const seen = new Set<string>();
        for (const u of p.units ?? []) {
          if (!u.character_id || seen.has(u.character_id)) continue;
          seen.add(u.character_id);
          const prev = map.get(u.character_id) ?? { games: 0, sum: 0 };
          prev.games += 1;
          prev.sum += pl;
          map.set(u.character_id, prev);
        }
      } else if (scope === "items") {
        const seen = new Set<string>();
        for (const u of p.units ?? []) {
          for (const itemId of u.itemNames ?? []) {
            if (!itemId || seen.has(itemId)) continue;
            const info = resolveItem(itemId, cdragon.items);
            if (info?.isComponent) continue;
            seen.add(itemId);
            const prev = map.get(itemId) ?? { games: 0, sum: 0 };
            prev.games += 1;
            prev.sum += pl;
            map.set(itemId, prev);
          }
        }
      } else {
        for (const tr of p.traits ?? []) {
          if (tr.style <= 0 || tr.num_units <= 0) continue;
          const key = `${tr.name}__${tr.num_units}`;
          const prev = map.get(key) ?? { games: 0, sum: 0 };
          prev.games += 1;
          prev.sum += pl;
          map.set(key, prev);
        }
      }
    }
  }

  return { totalBoards, map };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const region = (searchParams.get("region") ?? "global").toLowerCase();
    const patch = searchParams.get("patch") || "all";
    const rawScope = searchParams.get("scope") ?? "units";
    const scope: "units" | "traits" | "items" =
      rawScope === "traits" || rawScope === "items" ? rawScope : "units";

    const [{ rows, availablePatches }, cdragon] = await Promise.all([
      loadMatchesForRegion(region, patch),
      getCDragonData(),
    ]);

    if (rows.length < 4) {
      return NextResponse.json({
        windowLabel: "Histórico insuficiente para tendências",
        trends: [],
        availablePatches,
      });
    }

    // Ordena cronologicamente (mais antigas -> mais recentes)
    const sorted = [...rows].sort((a, b) => a.game_datetime - b.game_datetime);
    const minTs = sorted[0].game_datetime;
    const maxTs = sorted[sorted.length - 1].game_datetime;
    const spanHours = (maxTs - minTs) / (1000 * 60 * 60);

    let previousMatches: LoadedMatchRow[];
    let currentMatches: LoadedMatchRow[];
    let windowLabel: string;

    if (spanHours > 48) {
      const cutoff = maxTs - 36 * 60 * 60 * 1000;
      previousMatches = sorted.filter((m) => m.game_datetime < cutoff);
      currentMatches = sorted.filter((m) => m.game_datetime >= cutoff);
      windowLabel = `Comparando últimas 36h (${currentMatches.length} partidas) vs. período anterior (${previousMatches.length} partidas)`;
    } else {
      const mid = Math.floor(sorted.length / 2);
      previousMatches = sorted.slice(0, mid);
      currentMatches = sorted.slice(mid);
      windowLabel = `Comparando ${currentMatches.length} partidas recentes vs. ${previousMatches.length} anteriores`;
    }

    const prevStats = collectScopeCounts(previousMatches, scope, cdragon);
    const currStats = collectScopeCounts(currentMatches, scope, cdragon);

    // 5 buckets cronológicos para Sparkline
    const BUCKETS = 5;
    const bucketSize = Math.max(1, Math.floor(sorted.length / BUCKETS));
    const bucketMaps: Array<Map<string, EntityBucketStat>> = [];
    for (let b = 0; b < BUCKETS; b++) {
      const start = b * bucketSize;
      const end = b === BUCKETS - 1 ? sorted.length : (b + 1) * bucketSize;
      bucketMaps.push(
        collectScopeCounts(sorted.slice(start, end), scope, cdragon).map
      );
    }

    const minSample = sorted.length >= 100 ? 5 : 2;
    const trends: Array<{
      id: string;
      games: number;
      currentAvp: number;
      previousAvp: number;
      avpDelta: number;
      currentPickRate: number;
      previousPickRate: number;
      pickRateDelta: number;
      sparkline: number[];
    }> = [];

    for (const [id, curr] of currStats.map.entries()) {
      const prev = prevStats.map.get(id);
      if (!prev) continue;
      if (curr.games < minSample || prev.games < minSample) continue;

      const currentAvp = round2(curr.sum / curr.games);
      const previousAvp = round2(prev.sum / prev.games);
      const currentPickRate = round2(
        (curr.games / Math.max(1, currStats.totalBoards)) * 100
      );
      const previousPickRate = round2(
        (prev.games / Math.max(1, prevStats.totalBoards)) * 100
      );

      const sparkline = bucketMaps.map((bMap) => {
        const entry = bMap.get(id);
        if (!entry || entry.games === 0) return currentAvp;
        return round2(entry.sum / entry.games);
      });

      trends.push({
        id,
        games: curr.games + prev.games,
        currentAvp,
        previousAvp,
        avpDelta: round2(currentAvp - previousAvp),
        currentPickRate,
        previousPickRate,
        pickRateDelta: round2(currentPickRate - previousPickRate),
        sparkline,
      });
    }

    trends.sort((a, b) => a.avpDelta - b.avpDelta);

    return NextResponse.json({
      windowLabel,
      trends,
      availablePatches,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro ao calcular tendências.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
