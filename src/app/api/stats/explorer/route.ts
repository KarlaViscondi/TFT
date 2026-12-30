import { NextResponse } from "next/server";
import { resolveItem } from "@/lib/cdragon/assets";
import { getCDragonData } from "@/lib/cdragon/cache";
import { loadMatchesForRegion } from "@/lib/stats/matchLoader";
import type { RiotMatchParticipant } from "@/types/tft";

export interface ExplorerUnitFilter {
  characterId: string;
  mode: "include" | "exclude";
  minStars?: 1 | 2 | 3;
  items?: string[];
}

export interface ExplorerItemFilter {
  itemId: string;
  mode: "include" | "exclude";
}

export interface ExplorerTraitFilter {
  traitId: string;
  minCount: number;
}

interface ExplorerBody {
  region?: string;
  patch?: string;
  filters?: {
    units?: ExplorerUnitFilter[];
    items?: ExplorerItemFilter[];
    traits?: ExplorerTraitFilter[];
    minLevel?: number;
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function matchesFilters(
  p: RiotMatchParticipant,
  units: ExplorerUnitFilter[],
  items: ExplorerItemFilter[],
  traits: ExplorerTraitFilter[],
  minLevel: number
): boolean {
  if (minLevel > 0 && (p.level ?? 0) < minLevel) return false;

  const pUnits = p.units ?? [];
  const pTraits = p.traits ?? [];

  for (const uf of units) {
    const matching = pUnits.filter((u) => u.character_id === uf.characterId);
    if (uf.mode === "exclude") {
      if (matching.length > 0) return false;
    } else {
      if (matching.length === 0) return false;
      const minStars = uf.minStars ?? 1;
      const hasStars = matching.some((u) => (u.tier ?? 1) >= minStars);
      if (!hasStars) return false;

      if (uf.items && uf.items.length > 0) {
        const hasRequiredItems = matching.some((u) => {
          const uItems = u.itemNames ?? [];
          return uf.items!.every((reqItem) => uItems.includes(reqItem));
        });
        if (!hasRequiredItems) return false;
      }
    }
  }

  if (items.length > 0) {
    const boardItems = new Set<string>();
    for (const u of pUnits) {
      for (const it of u.itemNames ?? []) {
        if (it) boardItems.add(it);
      }
    }

    for (const itf of items) {
      const present = boardItems.has(itf.itemId);
      if (itf.mode === "include" && !present) return false;
      if (itf.mode === "exclude" && present) return false;
    }
  }

  for (const tf of traits) {
    const found = pTraits.find(
      (t) => t.name === tf.traitId && t.style > 0 && t.num_units >= tf.minCount
    );
    if (!found) return false;
  }

  return true;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as ExplorerBody;
    const region = (body.region ?? "global").toLowerCase();
    const patch = body.patch || "all";
    const filters = body.filters ?? {};
    const unitFilters = filters.units ?? [];
    const itemFilters = filters.items ?? [];
    const traitFilters = filters.traits ?? [];
    const minLevel = Number(filters.minLevel ?? 0);

    const [{ rows, availablePatches }, cdragon] = await Promise.all([
      loadMatchesForRegion(region, patch),
      getCDragonData(),
    ]);

    const matched: RiotMatchParticipant[] = [];
    for (const row of rows) {
      for (const p of row.participants ?? []) {
        if (matchesFilters(p, unitFilters, itemFilters, traitFilters, minLevel)) {
          matched.push(p);
        }
      }
    }

    const totalGames = matched.length;
    const placementDistribution = [0, 0, 0, 0, 0, 0, 0, 0];

    if (totalGames === 0) {
      return NextResponse.json({
        summary: {
          games: 0,
          avgPlacement: 0,
          top4Rate: 0,
          winRate: 0,
          placementDistribution,
        },
        topUnits: [],
        topItems: [],
        topTraits: [],
        availablePatches,
      });
    }

    let placementSum = 0;
    let top4Count = 0;
    let winCount = 0;

    const includedUnitIds = new Set(
      unitFilters.filter((u) => u.mode === "include").map((u) => u.characterId)
    );

    const unitAcc = new Map<string, { games: number; sum: number }>();
    const itemAcc = new Map<string, { games: number; sum: number }>();
    const traitAcc = new Map<
      string,
      { traitId: string; numUnits: number; games: number; sum: number }
    >();

    for (const p of matched) {
      const pl = p.placement;
      placementSum += pl;
      if (pl >= 1 && pl <= 8) placementDistribution[pl - 1] += 1;
      if (pl <= 4) top4Count += 1;
      if (pl === 1) winCount += 1;

      const seenUnits = new Set<string>();
      const seenItems = new Set<string>();

      for (const u of p.units ?? []) {
        const cid = u.character_id;
        if (cid && !seenUnits.has(cid)) {
          seenUnits.add(cid);
          if (!includedUnitIds.has(cid)) {
            const prev = unitAcc.get(cid) ?? { games: 0, sum: 0 };
            prev.games += 1;
            prev.sum += pl;
            unitAcc.set(cid, prev);
          }
        }

        for (const itemId of u.itemNames ?? []) {
          if (!itemId || seenItems.has(itemId)) continue;
          const info = resolveItem(itemId, cdragon.items);
          if (info?.isComponent) continue;
          seenItems.add(itemId);
          const prev = itemAcc.get(itemId) ?? { games: 0, sum: 0 };
          prev.games += 1;
          prev.sum += pl;
          itemAcc.set(itemId, prev);
        }
      }

      for (const tr of p.traits ?? []) {
        if (tr.style <= 0 || tr.num_units <= 0) continue;
        const key = `${tr.name}__${tr.num_units}`;
        const prev = traitAcc.get(key) ?? {
          traitId: tr.name,
          numUnits: tr.num_units,
          games: 0,
          sum: 0,
        };
        prev.games += 1;
        prev.sum += pl;
        traitAcc.set(key, prev);
      }
    }

    const baseAvp = placementSum / totalGames;
    const minSample = totalGames >= 30 ? 3 : 1;

    const topUnits = [...unitAcc.entries()]
      .filter(([, v]) => v.games >= minSample)
      .map(([characterId, v]) => {
        const avgPlacement = round2(v.sum / v.games);
        return {
          characterId,
          games: v.games,
          avgPlacement,
          delta: round2(avgPlacement - baseAvp),
        };
      })
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 15);

    const topItems = [...itemAcc.entries()]
      .filter(([, v]) => v.games >= minSample)
      .map(([itemId, v]) => {
        const avgPlacement = round2(v.sum / v.games);
        return {
          itemId,
          games: v.games,
          avgPlacement,
          delta: round2(avgPlacement - baseAvp),
        };
      })
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 15);

    const topTraits = [...traitAcc.values()]
      .filter((v) => v.games >= minSample)
      .map((v) => {
        const avgPlacement = round2(v.sum / v.games);
        return {
          traitId: v.traitId,
          numUnits: v.numUnits,
          games: v.games,
          avgPlacement,
          delta: round2(avgPlacement - baseAvp),
        };
      })
      .sort((a, b) => a.delta - b.delta)
      .slice(0, 10);

    return NextResponse.json({
      summary: {
        games: totalGames,
        avgPlacement: round2(baseAvp),
        top4Rate: round2((top4Count / totalGames) * 100),
        winRate: round2((winCount / totalGames) * 100),
        placementDistribution,
      },
      topUnits,
      topItems,
      topTraits,
      availablePatches,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Erro no Explorador de Dados.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
