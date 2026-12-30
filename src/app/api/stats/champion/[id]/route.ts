import { NextResponse } from "next/server";
import { resolveItem } from "@/lib/cdragon/assets";
import { getCDragonData } from "@/lib/cdragon/cache";
import { loadMatchesForRegion } from "@/lib/stats/matchLoader";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { CompStatsRow, TierRank } from "@/types/tft";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const TIER_ORDER: Record<TierRank, number> = { S: 0, A: 1, B: 2, C: 3 };

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: rawId } = await context.params;
    const championId = decodeURIComponent(rawId);
    const { searchParams } = new URL(request.url);
    const region = (searchParams.get("region") ?? "global").toLowerCase();
    const patch = searchParams.get("patch") || "all";

    const supabase = getSupabaseClient();
    const cdragon = await getCDragonData();
    if (!cdragon.champions[championId]) {
      return NextResponse.json(
        { error: "Campeão não encontrado.", notFound: true },
        { status: 404 }
      );
    }

    const [{ rows, availablePatches }, { data: compRows }] =
      await Promise.all([
        loadMatchesForRegion(region, patch),
        supabase
          .from("comp_stats")
          .select("*")
          .eq("platform", region)
          .eq("patch", patch)
          .limit(120),
      ]);

    let totalBoards = 0;
    let games = 0;
    let sumPlacement = 0;
    let top4Count = 0;
    let winCount = 0;
    let sumStars = 0;
    let threeStarCount = 0;
    const placementDistribution = [0, 0, 0, 0, 0, 0, 0, 0];

    const starBuckets = new Map<
      number,
      { games: number; sum: number; top4: number; wins: number }
    >();
    const itemAcc = new Map<
      string,
      { games: number; sum: number; top4: number }
    >();
    const trioAcc = new Map<
      string,
      { items: string[]; games: number; sum: number; top4: number }
    >();
    const pairAcc = new Map<
      string,
      { items: string[]; games: number; sum: number; top4: number }
    >();
    const partnerAcc = new Map<
      string,
      { games: number; sum: number; top4: number }
    >();
    const traitAcc = new Map<
      string,
      {
        traitId: string;
        numUnits: number;
        style: number;
        games: number;
        sum: number;
      }
    >();

    for (const row of rows) {
      for (const p of row.participants ?? []) {
        totalBoards += 1;
        const pUnits = p.units ?? [];
        const copies = pUnits.filter((u) => u.character_id === championId);
        if (copies.length === 0) continue;

        games += 1;
        const pl = p.placement;
        sumPlacement += pl;
        if (pl >= 1 && pl <= 8) placementDistribution[pl - 1] += 1;
        if (pl <= 4) top4Count += 1;
        if (pl === 1) winCount += 1;

        // Deduplica por tabuleiro: maior estrela entre as cópias
        let maxTier = 1;
        let bestCopyItems: string[] = [];
        const boardCompleteItems = new Set<string>();

        for (const c of copies) {
          const t = Math.min(3, Math.max(1, c.tier ?? 1));
          const complete = (c.itemNames ?? []).filter((it) => {
            if (!it) return false;
            const info = resolveItem(it, cdragon.items);
            return !info?.isComponent;
          });
          if (
            t > maxTier ||
            (t === maxTier && complete.length > bestCopyItems.length)
          ) {
            maxTier = t;
            bestCopyItems = complete;
          } else if (bestCopyItems.length === 0 && complete.length > 0) {
            bestCopyItems = complete;
          }
          for (const it of complete) {
            boardCompleteItems.add(it);
          }
        }

        sumStars += maxTier;
        if (maxTier === 3) threeStarCount += 1;

        const sb = starBuckets.get(maxTier) ?? {
          games: 0,
          sum: 0,
          top4: 0,
          wins: 0,
        };
        sb.games += 1;
        sb.sum += pl;
        if (pl <= 4) sb.top4 += 1;
        if (pl === 1) sb.wins += 1;
        starBuckets.set(maxTier, sb);

        // Itens individuais (deduplicados por tabuleiro)
        for (const it of boardCompleteItems) {
          const prev = itemAcc.get(it) ?? { games: 0, sum: 0, top4: 0 };
          prev.games += 1;
          prev.sum += pl;
          if (pl <= 4) prev.top4 += 1;
          itemAcc.set(it, prev);
        }

        // Trios e pares de itens completos na cópia principal
        if (bestCopyItems.length >= 3) {
          const trio = [...bestCopyItems.slice(0, 3)].sort();
          const key = trio.join("|");
          const prev = trioAcc.get(key) ?? {
            items: trio,
            games: 0,
            sum: 0,
            top4: 0,
          };
          prev.games += 1;
          prev.sum += pl;
          if (pl <= 4) prev.top4 += 1;
          trioAcc.set(key, prev);
        } else if (bestCopyItems.length === 2) {
          const pair = [...bestCopyItems].sort();
          const key = pair.join("|");
          const prev = pairAcc.get(key) ?? {
            items: pair,
            games: 0,
            sum: 0,
            top4: 0,
          };
          prev.games += 1;
          prev.sum += pl;
          if (pl <= 4) prev.top4 += 1;
          pairAcc.set(key, prev);
        }

        // Parceiros no mesmo tabuleiro (deduplicados)
        const seenPartners = new Set<string>();
        for (const u of pUnits) {
          if (!u.character_id || u.character_id === championId) continue;
          if (seenPartners.has(u.character_id)) continue;
          seenPartners.add(u.character_id);
          const prev = partnerAcc.get(u.character_id) ?? {
            games: 0,
            sum: 0,
            top4: 0,
          };
          prev.games += 1;
          prev.sum += pl;
          if (pl <= 4) prev.top4 += 1;
          partnerAcc.set(u.character_id, prev);
        }

        // Sinergias ativas no tabuleiro
        for (const tr of p.traits ?? []) {
          if (tr.style <= 0 || tr.num_units <= 0) continue;
          const key = `${tr.name}__${tr.num_units}`;
          const prev = traitAcc.get(key) ?? {
            traitId: tr.name,
            numUnits: tr.num_units,
            style: tr.style,
            games: 0,
            sum: 0,
          };
          prev.games += 1;
          prev.sum += pl;
          traitAcc.set(key, prev);
        }
      }
    }

    const baseAvp = games > 0 ? sumPlacement / games : 0;

    const summary = {
      games,
      avgPlacement: games > 0 ? round2(baseAvp) : 0,
      top4Rate: games > 0 ? round2((top4Count / games) * 100) : 0,
      winRate: games > 0 ? round2((winCount / games) * 100) : 0,
      pickRate: totalBoards > 0 ? round2((games / totalBoards) * 100) : 0,
      avgStars: games > 0 ? round2(sumStars / games) : 0,
      threeStarRate: games > 0 ? round2((threeStarCount / games) * 100) : 0,
      placementDistribution,
    };

    const byStars = [1, 2, 3].map((stars) => {
      const b = starBuckets.get(stars);
      if (!b || b.games === 0) {
        return { stars, games: 0, avgPlacement: 0, top4Rate: 0, winRate: 0 };
      }
      return {
        stars,
        games: b.games,
        avgPlacement: round2(b.sum / b.games),
        top4Rate: round2((b.top4 / b.games) * 100),
        winRate: round2((b.wins / b.games) * 100),
      };
    });

    const allItems = [...itemAcc.entries()].map(([itemId, v]) => {
      const avp = round2(v.sum / v.games);
      return {
        itemId,
        games: v.games,
        avgPlacement: avp,
        delta: round2(avp - baseAvp),
        top4Rate: round2((v.top4 / v.games) * 100),
        lowSample: v.games < 10,
      };
    });
    const items10 = allItems.filter((x) => x.games >= 10);
    const chosenItems =
      items10.length >= 3
        ? items10
        : allItems.filter((x) => x.games >= 5);

    const bestItems = chosenItems
      .sort((a, b) => a.delta - b.delta || b.games - a.games)
      .slice(0, 12);

    const allTrios = [...trioAcc.values()].map((v) => {
      const avp = round2(v.sum / v.games);
      return {
        items: v.items,
        games: v.games,
        avgPlacement: avp,
        delta: round2(avp - baseAvp),
        top4Rate: round2((v.top4 / v.games) * 100),
        isPair: false,
        lowSample: v.games < 10,
      };
    });
    const trios10 = allTrios.filter((x) => x.games >= 10);
    const trios5 = allTrios.filter((x) => x.games >= 5);

    let chosenBuilds = trios10.length > 0 ? trios10 : trios5;
    if (chosenBuilds.length === 0 && pairAcc.size > 0) {
      const allPairs = [...pairAcc.values()].map((v) => {
        const avp = round2(v.sum / v.games);
        return {
          items: v.items,
          games: v.games,
          avgPlacement: avp,
          delta: round2(avp - baseAvp),
          top4Rate: round2((v.top4 / v.games) * 100),
          isPair: true,
          lowSample: v.games < 10,
        };
      });
      const pairs10 = allPairs.filter((x) => x.games >= 10);
      chosenBuilds =
        pairs10.length > 0 ? pairs10 : allPairs.filter((x) => x.games >= 5);
    }

    const bestTrios = chosenBuilds
      .sort((a, b) => a.delta - b.delta || b.games - a.games)
      .slice(0, 6);

    const partnerMinStrong = Math.max(10, Math.floor(games * 0.05));
    const allPartners = [...partnerAcc.entries()].map(([characterId, v]) => {
      const avp = round2(v.sum / v.games);
      return {
        characterId,
        games: v.games,
        avgPlacement: avp,
        delta: round2(avp - baseAvp),
        top4Rate: round2((v.top4 / v.games) * 100),
        lowSample: v.games < 10,
      };
    });
    const strongPartners = allPartners.filter(
      (x) => x.games >= partnerMinStrong
    );
    const chosenPartners =
      strongPartners.length >= 3
        ? strongPartners
        : allPartners.filter((x) => x.games >= 5);

    const bestPartners = chosenPartners
      .sort((a, b) => a.delta - b.delta || b.games - a.games)
      .slice(0, 10);

    const bestTraits = [...traitAcc.values()]
      .filter((v) => v.games >= 5)
      .map((v) => {
        const avp = round2(v.sum / v.games);
        return {
          traitId: v.traitId,
          numUnits: v.numUnits,
          style: v.style,
          games: v.games,
          avgPlacement: avp,
          delta: round2(avp - baseAvp),
        };
      })
      .sort((a, b) => a.delta - b.delta || b.games - a.games)
      .slice(0, 8);

    const comps = ((compRows ?? []) as CompStatsRow[])
      .map((c) => {
        const unitMatch = (c.core_units ?? []).find(
          (u) => u.unit_id === championId
        );
        const capMatch = (c.late_game_upgrades ?? []).find(
          (u) => u.character_id === championId
        );
        if (!unitMatch && !capMatch) return null;
        const role: "core" | "flex" | "cap" = unitMatch
          ? unitMatch.is_flex
            ? "flex"
            : "core"
          : "cap";
        return {
          comp_key: c.comp_key,
          name: c.name,
          tier: c.tier,
          platform: c.platform,
          avg_placement: c.avg_placement,
          top4_rate: c.top4_rate,
          games_played: c.games_played,
          role,
          carries: (c.core_units ?? [])
            .filter((u) => !u.is_flex && (u.is_carry || u.best_items.length > 0))
            .slice(0, 3)
            .map((u) => u.unit_id),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort(
        (a, b) =>
          TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
          Number(a.avg_placement) - Number(b.avg_placement)
      );

    return NextResponse.json({
      championId,
      availablePatches,
      summary,
      byStars,
      bestItems,
      bestTrios,
      bestPartners,
      bestTraits,
      comps,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Erro ao carregar estatísticas do campeão.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
