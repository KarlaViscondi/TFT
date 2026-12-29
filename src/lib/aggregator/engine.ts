import { getCDragonData } from "@/lib/cdragon/cache";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  CDragonSetData,
  CompCoreTrait,
  CompCoreUnit,
  CompStatsRow,
  ItemHolderStat,
  ItemStatsRow,
  RiotMatchParticipant,
  TierRank,
  UnitStatsRow,
} from "@/types/tft";

interface MatchRow {
  match_id: string;
  platform: string;
  tft_set_number: number | null;
  participants: RiotMatchParticipant[];
}

interface UnitAccumulator {
  games: number;
  placementSum: number;
  top4: number;
  wins: number;
  itemCounts: Map<string, number>;
}

interface ItemAccumulator {
  games: number;
  placementSum: number;
  top4: number;
  wins: number;
  holders: Map<string, { games: number; placementSum: number }>;
}

interface CompUnitAccumulator {
  games: number;
  tierSum: number;
  carryCount: number;
  itemCounts: Map<string, number>;
}

interface CompAccumulator {
  compKey: string;
  traitIds: [string, string];
  carryId: string;
  games: number;
  placementSum: number;
  top4: number;
  wins: number;
  units: Map<string, CompUnitAccumulator>;
  traitUnitSums: Map<string, { styleSum: number; numUnitsSum: number; count: number }>;
}

function slugifyKey(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeTier(
  avp: number,
  games: number,
  totalBoardsInScope: number
): TierRank {
  // Relevância mínima para evitar que comps com 1-2 jogos aleatórios virem Tier S
  const minRelevantGames = Math.max(3, Math.floor(totalBoardsInScope * 0.004));
  const isLowSample = games < minRelevantGames;

  if (!isLowSample && avp <= 4.15) return "S";
  if (avp <= 4.45 && games >= Math.max(2, Math.floor(minRelevantGames * 0.6))) return "A";
  if (avp <= 4.85) return "B";
  return "C";
}

function identifyMainCarry(
  participant: RiotMatchParticipant,
  cdragon: CDragonSetData
): string | null {
  const units = participant.units ?? [];
  if (units.length === 0) return null;

  const withItems = units.filter((u) => (u.itemNames?.length ?? 0) >= 2);
  const pool = withItems.length > 0 ? withItems : units;

  const sorted = [...pool].sort((a, b) => {
    const costA = cdragon.champions[a.character_id]?.cost ?? a.rarity ?? 1;
    const costB = cdragon.champions[b.character_id]?.cost ?? b.rarity ?? 1;
    if (costB !== costA) return costB - costA;

    const itemsA = a.itemNames?.length ?? 0;
    const itemsB = b.itemNames?.length ?? 0;
    if (itemsB !== itemsA) return itemsB - itemsA;

    return (b.tier ?? 1) - (a.tier ?? 1);
  });

  return sorted[0]?.character_id ?? null;
}

function identifyTopTwoTraits(participant: RiotMatchParticipant): [string, string] | null {
  const active = (participant.traits ?? []).filter((t) => t.style > 0 && t.num_units > 0);
  if (active.length < 2) return null;

  const sorted = [...active].sort((a, b) => {
    if (b.style !== a.style) return b.style - a.style;
    if (b.num_units !== a.num_units) return b.num_units - a.num_units;
    return a.name.localeCompare(b.name);
  });

  const first = sorted[0].name;
  const second = sorted[1].name;
  // Ordena alfabeticamente para comp_key estável quando duas traits empatam
  return first <= second ? [first, second] : [second, first];
}

function assignHexPositions(units: CompCoreUnit[], cdragon: CDragonSetData): CompCoreUnit[] {
  const frontCols = [1, 3, 5, 2, 4, 0, 6];
  const backCols = [0, 6, 1, 5, 2, 4, 3];
  let frontIdx = 0;
  let backIdx = 0;

  return units.map((u) => {
    const cost = cdragon.champions[u.unit_id]?.cost ?? 1;
    const isFrontline = !u.is_carry && cost <= 3;

    if (isFrontline) {
      const col = frontCols[frontIdx % frontCols.length];
      const row = frontIdx >= frontCols.length ? 1 : 0;
      frontIdx++;
      return { ...u, suggested_row: row, suggested_col: col };
    }

    const col = backCols[backIdx % backCols.length];
    const row = backIdx >= backCols.length ? 2 : 3;
    backIdx++;
    return { ...u, suggested_row: row, suggested_col: col };
  });
}

function aggregateScope(
  boards: Array<{ participant: RiotMatchParticipant }>,
  platform: string,
  cdragon: CDragonSetData
): {
  comps: CompStatsRow[];
  units: UnitStatsRow[];
  items: ItemStatsRow[];
} {
  const unitAccMap = new Map<string, UnitAccumulator>();
  const itemAccMap = new Map<string, ItemAccumulator>();
  const compAccMap = new Map<string, CompAccumulator>();

  for (const { participant } of boards) {
    const placement = participant.placement;
    const isTop4 = placement <= 4 ? 1 : 0;
    const isWin = placement === 1 ? 1 : 0;

    // 1. Unit & Item stats
    for (const unit of participant.units ?? []) {
      const unitId = unit.character_id;
      if (!unitId) continue;

      let uAcc = unitAccMap.get(unitId);
      if (!uAcc) {
        uAcc = {
          games: 0,
          placementSum: 0,
          top4: 0,
          wins: 0,
          itemCounts: new Map(),
        };
        unitAccMap.set(unitId, uAcc);
      }
      uAcc.games += 1;
      uAcc.placementSum += placement;
      uAcc.top4 += isTop4;
      uAcc.wins += isWin;

      for (const itemId of unit.itemNames ?? []) {
        if (!itemId) continue;
        uAcc.itemCounts.set(itemId, (uAcc.itemCounts.get(itemId) ?? 0) + 1);

        let iAcc = itemAccMap.get(itemId);
        if (!iAcc) {
          iAcc = {
            games: 0,
            placementSum: 0,
            top4: 0,
            wins: 0,
            holders: new Map(),
          };
          itemAccMap.set(itemId, iAcc);
        }
        iAcc.games += 1;
        iAcc.placementSum += placement;
        iAcc.top4 += isTop4;
        iAcc.wins += isWin;

        const holder = iAcc.holders.get(unitId) ?? { games: 0, placementSum: 0 };
        holder.games += 1;
        holder.placementSum += placement;
        iAcc.holders.set(unitId, holder);
      }
    }

    // 2. Comp grouping: 2 traits com maior nível ativo + carry principal
    const topTraits = identifyTopTwoTraits(participant);
    const carryId = identifyMainCarry(participant, cdragon);
    if (!topTraits || !carryId) continue;

    const compKey = slugifyKey(`${topTraits[0]}_${topTraits[1]}_${carryId}`);
    let cAcc = compAccMap.get(compKey);
    if (!cAcc) {
      cAcc = {
        compKey,
        traitIds: topTraits,
        carryId,
        games: 0,
        placementSum: 0,
        top4: 0,
        wins: 0,
        units: new Map(),
        traitUnitSums: new Map(),
      };
      compAccMap.set(compKey, cAcc);
    }

    cAcc.games += 1;
    cAcc.placementSum += placement;
    cAcc.top4 += isTop4;
    cAcc.wins += isWin;

    for (const unit of participant.units ?? []) {
      const uid = unit.character_id;
      if (!uid) continue;
      let cu = cAcc.units.get(uid);
      if (!cu) {
        cu = { games: 0, tierSum: 0, carryCount: 0, itemCounts: new Map() };
        cAcc.units.set(uid, cu);
      }
      cu.games += 1;
      cu.tierSum += unit.tier ?? 1;
      if (uid === carryId) cu.carryCount += 1;
      for (const item of unit.itemNames ?? []) {
        if (!item) continue;
        cu.itemCounts.set(item, (cu.itemCounts.get(item) ?? 0) + 1);
      }
    }

    for (const tr of participant.traits ?? []) {
      if (tr.style <= 0) continue;
      const prev = cAcc.traitUnitSums.get(tr.name) ?? {
        styleSum: 0,
        numUnitsSum: 0,
        count: 0,
      };
      prev.styleSum += tr.style;
      prev.numUnitsSum += tr.num_units;
      prev.count += 1;
      cAcc.traitUnitSums.set(tr.name, prev);
    }
  }

  const nowIso = new Date().toISOString();

  // Build UnitStatsRow[]
  const units: UnitStatsRow[] = [];
  for (const [unitId, u] of unitAccMap.entries()) {
    const bestItems = [...u.itemCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => id);

    units.push({
      unit_id: unitId,
      platform,
      games_played: u.games,
      avg_placement: round2(u.placementSum / u.games),
      top4_rate: round2((u.top4 / u.games) * 100),
      win_rate: round2((u.wins / u.games) * 100),
      best_items: bestItems,
      updated_at: nowIso,
    });
  }

  // Build ItemStatsRow[]
  const items: ItemStatsRow[] = [];
  for (const [itemId, it] of itemAccMap.entries()) {
    const bestHolders: ItemHolderStat[] = [...it.holders.entries()]
      .sort((a, b) => b[1].games - a[1].games)
      .slice(0, 4)
      .map(([unitId, h]) => ({
        unit_id: unitId,
        games: h.games,
        avg_placement: round2(h.placementSum / h.games),
      }));

    items.push({
      item_id: itemId,
      platform,
      games_played: it.games,
      avg_placement: round2(it.placementSum / it.games),
      top4_rate: round2((it.top4 / it.games) * 100),
      win_rate: round2((it.wins / it.games) * 100),
      best_holders: bestHolders,
      updated_at: nowIso,
    });
  }

  // Build CompStatsRow[]
  const minGamesForComp = boards.length >= 40 ? 2 : 1;
  const comps: CompStatsRow[] = [];

  for (const c of compAccMap.values()) {
    if (c.games < minGamesForComp) continue;

    const avp = round2(c.placementSum / c.games);
    const top4Rate = round2((c.top4 / c.games) * 100);
    const winRate = round2((c.wins / c.games) * 100);
    const tier = computeTier(avp, c.games, boards.length);

    const t1Name = cdragon.traits[c.traitIds[0]]?.name ?? c.traitIds[0];
    const t2Name = cdragon.traits[c.traitIds[1]]?.name ?? c.traitIds[1];
    const carryName = cdragon.champions[c.carryId]?.name ?? c.carryId;

    const rawUnits: CompCoreUnit[] = [...c.units.entries()]
      .map(([unitId, cu]) => {
        const sortedItems = [...cu.itemCounts.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([id]) => id);

        return {
          unit_id: unitId,
          frequency: round2((cu.games / c.games) * 100),
          avg_tier: round2(cu.tierSum / cu.games),
          is_carry: unitId === c.carryId || cu.carryCount > 0,
          best_items: sortedItems.slice(0, 3),
          alt_items: sortedItems.slice(3, 6),
        };
      })
      .filter((u) => u.frequency >= 35 || u.is_carry)
      .sort((a, b) => {
        if (b.frequency !== a.frequency) return b.frequency - a.frequency;
        const costA = cdragon.champions[a.unit_id]?.cost ?? 1;
        const costB = cdragon.champions[b.unit_id]?.cost ?? 1;
        return costB - costA;
      })
      .slice(0, 9);

    const coreUnits = assignHexPositions(rawUnits, cdragon);

    const coreTraits: CompCoreTrait[] = [...c.traitUnitSums.entries()]
      .filter(([, stats]) => stats.count / c.games >= 0.45)
      .map(([traitId, stats]) => ({
        trait_id: traitId,
        num_units: Math.max(1, Math.round(stats.numUnitsSum / stats.count)),
        style: Math.max(1, Math.round(stats.styleSum / stats.count)),
      }))
      .sort((a, b) => {
        if (b.style !== a.style) return b.style - a.style;
        return b.num_units - a.num_units;
      })
      .slice(0, 6);

    comps.push({
      comp_key: c.compKey,
      name: `${t1Name} ${t2Name} ${carryName}`,
      platform,
      tier,
      games_played: c.games,
      avg_placement: avp,
      top4_rate: top4Rate,
      win_rate: winRate,
      core_units: coreUnits,
      core_traits: coreTraits,
      updated_at: nowIso,
    });
  }

  return { comps, units, items };
}

export interface AggregationResult {
  setNumber: number;
  matchesProcessed: number;
  platformsUpdated: string[];
  compsCount: number;
  unitsCount: number;
  itemsCount: number;
}

/**
 * Lê as partidas do Set mais recente na tabela `matches` e recalcula
 * `comp_stats`, `unit_stats` e `item_stats` por servidor e em `global`.
 */
export async function runAggregation(): Promise<AggregationResult> {
  const supabase = getSupabaseAdmin();
  const cdragon = await getCDragonData();
  const targetSet = cdragon.setNumber;

  const { data: matchRows, error } = await supabase
    .from("matches")
    .select("match_id, platform, tft_set_number, participants")
    .eq("tft_set_number", targetSet)
    .order("game_datetime", { ascending: false })
    .limit(1500);

  if (error) {
    throw new Error(`Erro ao ler partidas para agregação: ${error.message}`);
  }

  const rows = (matchRows ?? []) as MatchRow[];
  if (rows.length === 0) {
    return {
      setNumber: targetSet,
      matchesProcessed: 0,
      platformsUpdated: [],
      compsCount: 0,
      unitsCount: 0,
      itemsCount: 0,
    };
  }

  const boardsByPlatform = new Map<
    string,
    Array<{ participant: RiotMatchParticipant }>
  >();
  const globalBoards: Array<{ participant: RiotMatchParticipant }> = [];

  for (const row of rows) {
    const plat = row.platform.toLowerCase();
    const list = boardsByPlatform.get(plat) ?? [];
    for (const p of row.participants ?? []) {
      list.push({ participant: p });
      globalBoards.push({ participant: p });
    }
    boardsByPlatform.set(plat, list);
  }

  const allComps: CompStatsRow[] = [];
  const allUnits: UnitStatsRow[] = [];
  const allItems: ItemStatsRow[] = [];
  const platformsUpdated: string[] = ["global"];

  const globalAgg = aggregateScope(globalBoards, "global", cdragon);
  allComps.push(...globalAgg.comps);
  allUnits.push(...globalAgg.units);
  allItems.push(...globalAgg.items);

  for (const [platform, boards] of boardsByPlatform.entries()) {
    platformsUpdated.push(platform);
    const platAgg = aggregateScope(boards, platform, cdragon);
    allComps.push(...platAgg.comps);
    allUnits.push(...platAgg.units);
    allItems.push(...platAgg.items);
  }

  // Limpa agregações antigas para evitar dados obsoletos de sets/comps anteriores
  await supabase.from("comp_stats").delete().neq("id", 0);
  await supabase.from("unit_stats").delete().neq("id", 0);
  await supabase.from("item_stats").delete().neq("id", 0);

  const chunkUpsert = async <T extends object>(
    table: string,
    items: T[],
    onConflict: string
  ) => {
    const chunkSize = 200;
    for (let i = 0; i < items.length; i += chunkSize) {
      const slice = items.slice(i, i + chunkSize);
      const { error: upErr } = await supabase
        .from(table)
        .upsert(slice, { onConflict });
      if (upErr) {
        throw new Error(`Erro ao gravar em ${table}: ${upErr.message}`);
      }
    }
  };

  await chunkUpsert("comp_stats", allComps, "comp_key,platform");
  await chunkUpsert("unit_stats", allUnits, "unit_id,platform");
  await chunkUpsert("item_stats", allItems, "item_id,platform");

  return {
    setNumber: targetSet,
    matchesProcessed: rows.length,
    platformsUpdated,
    compsCount: allComps.length,
    unitsCount: allUnits.length,
    itemsCount: allItems.length,
  };
}
