import { resolveItem } from "@/lib/cdragon/assets";
import { getCDragonData } from "@/lib/cdragon/cache";
import { extractPatch } from "@/lib/stats/patch";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import type {
  CDragonSetData,
  CompCoreTrait,
  CompCoreUnit,
  CompStatsRow,
  ItemHolderStat,
  ItemStatsRow,
  LateGameUpgrade,
  RiotMatchParticipant,
  TierRank,
  TraitStatsRow,
  UnitStatsRow,
} from "@/types/tft";

export interface MatchRow {
  match_id: string;
  platform: string;
  tft_set_number: number | null;
  game_version?: string | null;
  participants: RiotMatchParticipant[];
}

interface UnitBoardEntry {
  placement: number;
  items: string[]; // apenas itens completos (sem componentes básicos)
}

interface UnitAccumulator {
  games: number;
  placementSum: number;
  top4: number;
  wins: number;
  threeStar: number;
  boards: UnitBoardEntry[];
}

interface TraitBreakpointAccumulator {
  traitId: string;
  numUnits: number;
  styleCounts: Map<number, number>;
  games: number;
  placementSum: number;
  top4: number;
  wins: number;
}

interface ItemAccumulator {
  games: number;
  placementSum: number;
  top4: number;
  wins: number;
  holders: Map<string, { games: number; placementSum: number }>;
}

interface CompCluster {
  baseKey: string;
  boards: RiotMatchParticipant[];
  coreSet: Set<string>;
  mainCarryId: string;
  mainTraitId: string | null;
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

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function bayesianScore(placementSum: number, games: number, C = 3): number {
  return (placementSum + 4.5 * C) / (games + C);
}

function filterCompletedItems(
  itemNames: string[] | undefined,
  cdragon: CDragonSetData
): string[] {
  if (!itemNames || itemNames.length === 0) return [];
  return itemNames.filter((itemId) => {
    if (!itemId) return false;
    const info = resolveItem(itemId, cdragon.items);
    if (info?.isComponent) return false;
    return true;
  });
}

/**
 * Calcula o melhor trio BiS (Prioridade 1) ou top 3 individuais por AVP bayesiano (Prioridade 2),
 * além de 3 a 4 itens substitutos.
 */
function computeBestTrioAndAlts(
  boards: UnitBoardEntry[]
): { bestItems: string[]; altItems: string[] } {
  const itemizedBoards = boards.filter((b) => b.items.length > 0);
  const itemizedCount = itemizedBoards.length;
  if (itemizedCount === 0) {
    return { bestItems: [], altItems: [] };
  }

  const singleMap = new Map<string, { games: number; placementSum: number }>();
  const trioMap = new Map<
    string,
    { items: string[]; games: number; placementSum: number }
  >();

  for (const b of itemizedBoards) {
    const seenInBoard = new Set<string>();
    for (const itemId of b.items) {
      if (seenInBoard.has(itemId)) continue;
      seenInBoard.add(itemId);
      const prev = singleMap.get(itemId) ?? { games: 0, placementSum: 0 };
      prev.games += 1;
      prev.placementSum += b.placement;
      singleMap.set(itemId, prev);
    }

    if (b.items.length >= 3) {
      const trioSorted = [...b.items].slice(0, 3).sort();
      const key = trioSorted.join("|");
      const prevTrio = trioMap.get(key) ?? {
        items: trioSorted,
        games: 0,
        placementSum: 0,
      };
      prevTrio.games += 1;
      prevTrio.placementSum += b.placement;
      trioMap.set(key, prevTrio);
    }
  }

  const qualifyingTrios = [...trioMap.values()]
    .filter((t) => {
      if (itemizedCount >= 10) {
        return t.games >= 3 || t.games / itemizedCount >= 0.1;
      }
      return t.games >= 2;
    })
    .sort(
      (a, b) =>
        bayesianScore(a.placementSum, a.games) -
        bayesianScore(b.placementSum, b.games)
    );

  const rankedSingles = [...singleMap.entries()]
    .filter(([, st]) => st.games / itemizedCount >= 0.15 || itemizedCount <= 4)
    .sort(
      (a, b) =>
        bayesianScore(a[1].placementSum, a[1].games) -
        bayesianScore(b[1].placementSum, b[1].games)
    )
    .map(([id]) => id);

  let bestItems: string[] = [];

  if (qualifyingTrios.length > 0) {
    bestItems = qualifyingTrios[0].items;
  } else {
    const picked: string[] = [];
    const seen = new Set<string>();
    for (const id of rankedSingles) {
      if (picked.length >= 3) break;
      if (seen.has(id)) continue;
      seen.add(id);
      picked.push(id);
    }
    bestItems = picked;
  }

  const bestSet = new Set(bestItems);
  const altItems = rankedSingles.filter((id) => !bestSet.has(id)).slice(0, 4);

  return { bestItems, altItems };
}

function identifyMainCarry(
  participant: RiotMatchParticipant,
  cdragon: CDragonSetData,
  preferBaseRoster = true
): string | null {
  const allUnits = participant.units ?? [];
  if (allUnits.length === 0) return null;

  const baseUnits = preferBaseRoster
    ? allUnits.filter((u) => (cdragon.champions[u.character_id]?.cost ?? 1) <= 5)
    : allUnits;
  const units = baseUnits.length > 0 ? baseUnits : allUnits;

  const sorted = [...units].sort((a, b) => {
    const itemsA = filterCompletedItems(a.itemNames, cdragon).length;
    const itemsB = filterCompletedItems(b.itemNames, cdragon).length;
    if (itemsB !== itemsA) return itemsB - itemsA;

    const costA = cdragon.champions[a.character_id]?.cost ?? a.rarity ?? 1;
    const costB = cdragon.champions[b.character_id]?.cost ?? b.rarity ?? 1;
    if (costB !== costA) return costB - costA;

    return (b.tier ?? 1) - (a.tier ?? 1);
  });

  return sorted[0]?.character_id ?? null;
}

function identifyMainTrait(
  participant: RiotMatchParticipant
): { name: string; style: number; num_units: number } | null {
  const active = (participant.traits ?? []).filter(
    (t) => t.style > 0 && t.num_units > 0
  );
  if (active.length === 0) return null;

  const sorted = [...active].sort((a, b) => {
    if (b.style !== a.style) return b.style - a.style;
    if (b.num_units !== a.num_units) return b.num_units - a.num_units;
    return a.name.localeCompare(b.name);
  });

  return sorted[0];
}

/**
 * Etapa A: Pré-agrupamento base pela trait principal + carry principal
 * (ou pelas 3-4 peças de maior custo/itens para tabuleiros flex / Fast 9).
 */
function computeBaseClusterKey(
  participant: RiotMatchParticipant,
  cdragon: CDragonSetData
): { baseKey: string; mainTraitId: string | null; mainCarryId: string | null } {
  const mainCarryId = identifyMainCarry(participant, cdragon);
  const mainTrait = identifyMainTrait(participant);

  if (!mainCarryId) {
    return { baseKey: "", mainTraitId: null, mainCarryId: null };
  }

  // Se houver uma trait principal relevante (tier >= 2 ou >= 3 unidades), usa Trait + Carry
  if (mainTrait && (mainTrait.style >= 2 || mainTrait.num_units >= 3)) {
    return {
      baseKey: `${mainTrait.name}__${mainCarryId}`,
      mainTraitId: mainTrait.name,
      mainCarryId,
    };
  }

  // Tabuleiro flex / Fast 9 / Lendários: agrupa pelas 3-4 peças de custo 1-5 de maior custo/itens
  const allUnits = participant.units ?? [];
  const baseUnits = allUnits.filter(
    (u) => (cdragon.champions[u.character_id]?.cost ?? 1) <= 5
  );
  const flexPool = baseUnits.length > 0 ? baseUnits : allUnits;

  const flexUnits = [...flexPool]
    .sort((a, b) => {
      const costA = cdragon.champions[a.character_id]?.cost ?? a.rarity ?? 1;
      const costB = cdragon.champions[b.character_id]?.cost ?? b.rarity ?? 1;
      if (costB !== costA) return costB - costA;
      return (
        filterCompletedItems(b.itemNames, cdragon).length -
        filterCompletedItems(a.itemNames, cdragon).length
      );
    })
    .slice(0, 4)
    .map((u) => u.character_id)
    .sort();

  return {
    baseKey: `flex__${flexUnits.join("_")}`,
    mainTraitId: mainTrait?.name ?? null,
    mainCarryId,
  };
}

/**
 * Calcula o conjunto das 6-8 unidades principais do cluster (>= 30% de presença),
 * além do carry e trait dominantes.
 */
function refreshClusterProfile(
  cluster: CompCluster,
  cdragon: CDragonSetData
): void {
  const total = cluster.boards.length;
  const unitCounts = new Map<string, number>();
  const carryCounts = new Map<string, number>();
  const traitScores = new Map<string, number>();

  for (const b of cluster.boards) {
    const seen = new Set<string>();
    for (const u of b.units ?? []) {
      if (!u.character_id || seen.has(u.character_id)) continue;
      // Ignora campeões custo >= 6 na assinatura de clustering (agrupamento por plano 1-5)
      if ((cdragon.champions[u.character_id]?.cost ?? 1) >= 6) continue;
      seen.add(u.character_id);
      unitCounts.set(u.character_id, (unitCounts.get(u.character_id) ?? 0) + 1);
    }

    const carry = identifyMainCarry(b, cdragon);
    if (carry) carryCounts.set(carry, (carryCounts.get(carry) ?? 0) + 1);

    const trait = identifyMainTrait(b);
    if (trait) {
      traitScores.set(
        trait.name,
        (traitScores.get(trait.name) ?? 0) + trait.style * 10 + trait.num_units
      );
    }
  }

  const coreUnits = [...unitCounts.entries()]
    .filter(([, cnt]) => cnt / total >= 0.3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id]) => id);

  cluster.coreSet = new Set(coreUnits);

  const topCarry = [...carryCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (topCarry) cluster.mainCarryId = topCarry;

  const topTrait = [...traitScores.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  cluster.mainTraitId = topTrait ?? null;
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 0;
  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function countIntersection(a: Set<string>, b: Set<string>): number {
  let count = 0;
  for (const item of a) {
    if (b.has(item)) count += 1;
  }
  return count;
}

function assignHexPositions(
  units: CompCoreUnit[],
  cdragon: CDragonSetData
): CompCoreUnit[] {
  const frontCols = [1, 3, 5, 2, 4, 0, 6];
  const backCols = [0, 6, 1, 5, 2, 4, 3];
  let frontIdx = 0;
  let backIdx = 0;

  return units.map((u) => {
    if (u.is_flex) return u;
    const champ = cdragon.champions[u.unit_id];
    const range = champ?.stats?.range;
    const cost = champ?.cost ?? 1;
    const isFrontline =
      typeof range === "number" ? range <= 2 : !u.is_carry && cost <= 3;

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

function assignPercentileTiers(
  compsWithScore: Array<{
    comp: CompStatsRow;
    bayesianAvp: number;
    metaScore: number;
  }>
): CompStatsRow[] {
  const sorted = [...compsWithScore].sort(
    (a, b) => b.metaScore - a.metaScore
  );
  const n = sorted.length;
  if (n === 0) return [];

  const gamesSorted = sorted
    .map((c) => c.comp.games_played)
    .sort((a, b) => a - b);
  const medianGames = gamesSorted[Math.floor(n / 2)] ?? 1;

  const sMax = Math.min(6, Math.max(2, Math.ceil(n * 0.15)));
  const aCut = Math.ceil(n * 0.45);
  const bCut = Math.ceil(n * 0.8);

  let sCount = 0;

  return sorted.map((entry, idx) => {
    const { comp, bayesianAvp } = entry;
    let tier: TierRank;

    if (bayesianAvp > 4.65) {
      tier = bayesianAvp <= 4.85 && idx < bCut ? "B" : "C";
    } else if (
      sCount < sMax &&
      bayesianAvp <= 4.35 &&
      comp.games_played >= medianGames
    ) {
      tier = "S";
      sCount += 1;
    } else if (idx < aCut && bayesianAvp <= 4.55) {
      tier = "A";
    } else if (idx < bCut) {
      tier = "B";
    } else {
      tier = "C";
    }

    return {
      ...comp,
      tier,
    };
  });
}

function aggregateScope(
  boards: Array<{ participant: RiotMatchParticipant }>,
  platform: string,
  patch: string,
  cdragon: CDragonSetData
): {
  comps: CompStatsRow[];
  units: UnitStatsRow[];
  items: ItemStatsRow[];
  traits: TraitStatsRow[];
} {
  const unitAccMap = new Map<string, UnitAccumulator>();
  const itemAccMap = new Map<string, ItemAccumulator>();
  const traitAccMap = new Map<string, TraitBreakpointAccumulator>();
  const initialClusterMap = new Map<string, CompCluster>();

  for (const { participant } of boards) {
    const placement = participant.placement;
    const isTop4 = placement <= 4 ? 1 : 0;
    const isWin = placement === 1 ? 1 : 0;

    // 1. Unit & Item stats (deduplicado por tabuleiro para bater com o Explorador)
    const boardUnitMap = new Map<
      string,
      { maxTier: number; items: string[]; itemSet: Set<string> }
    >();

    for (const unit of participant.units ?? []) {
      const unitId = unit.character_id;
      if (!unitId) continue;

      const completedItems = filterCompletedItems(unit.itemNames, cdragon);
      let entry = boardUnitMap.get(unitId);
      if (!entry) {
        entry = { maxTier: unit.tier ?? 1, items: [], itemSet: new Set() };
        boardUnitMap.set(unitId, entry);
      } else {
        entry.maxTier = Math.max(entry.maxTier, unit.tier ?? 1);
      }

      for (const itemId of completedItems) {
        if (!entry.itemSet.has(itemId)) {
          entry.itemSet.add(itemId);
          entry.items.push(itemId);
        }
      }
    }

    for (const [unitId, entry] of boardUnitMap.entries()) {
      let uAcc = unitAccMap.get(unitId);
      if (!uAcc) {
        uAcc = {
          games: 0,
          placementSum: 0,
          top4: 0,
          wins: 0,
          threeStar: 0,
          boards: [],
        };
        unitAccMap.set(unitId, uAcc);
      }
      uAcc.games += 1;
      uAcc.placementSum += placement;
      uAcc.top4 += isTop4;
      uAcc.wins += isWin;
      if (entry.maxTier >= 3) uAcc.threeStar += 1;
      uAcc.boards.push({ placement, items: entry.items });

      for (const itemId of entry.items) {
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

    // 1.5. Trait + Breakpoint stats (agrupado por trait + breakpoint oficial do tier)
    for (const tr of participant.traits ?? []) {
      const activeTier = tr.tier_current ?? tr.style ?? 0;
      if (activeTier <= 0 || tr.style <= 0 || tr.num_units <= 0) continue;

      const traitEffects = cdragon.traits[tr.name]?.effects ?? [];
      const matchedEffect =
        traitEffects.find(
          (e) => tr.num_units >= e.minUnits && tr.num_units <= e.maxUnits
        ) ??
        [...traitEffects]
          .filter((e) => tr.num_units >= e.minUnits)
          .sort((a, b) => b.minUnits - a.minUnits)[0];
      const breakpointUnits = matchedEffect?.minUnits ?? tr.num_units;

      const tKey = `${tr.name}__${tr.style}__${breakpointUnits}`;
      let tAcc = traitAccMap.get(tKey);
      if (!tAcc) {
        tAcc = {
          traitId: tr.name,
          numUnits: breakpointUnits,
          styleCounts: new Map(),
          games: 0,
          placementSum: 0,
          top4: 0,
          wins: 0,
        };
        traitAccMap.set(tKey, tAcc);
      }
      tAcc.games += 1;
      tAcc.placementSum += placement;
      tAcc.top4 += isTop4;
      tAcc.wins += isWin;
      tAcc.styleCounts.set(tr.style, (tAcc.styleCounts.get(tr.style) ?? 0) + 1);
    }

    // 2. Etapa A: Pré-agrupamento base
    const { baseKey, mainTraitId, mainCarryId } = computeBaseClusterKey(
      participant,
      cdragon
    );
    if (!baseKey || !mainCarryId) continue;

    let cluster = initialClusterMap.get(baseKey);
    if (!cluster) {
      cluster = {
        baseKey,
        boards: [],
        coreSet: new Set(),
        mainCarryId,
        mainTraitId,
      };
      initialClusterMap.set(baseKey, cluster);
    }
    cluster.boards.push(participant);
  }

  // Perfilar todos os clusters iniciais e ordenar de forma 100% determinística
  const initialClusters = [...initialClusterMap.values()];
  for (const cl of initialClusters) {
    refreshClusterProfile(cl, cdragon);
  }
  initialClusters.sort(
    (a, b) =>
      b.boards.length - a.boards.length ||
      a.baseKey.localeCompare(b.baseKey)
  );

  // Etapa B (Passagem 1): Merge por Similaridade de Peças (custos 1-5)
  const mergedPass1: CompCluster[] = [];
  for (const candidate of initialClusters) {
    let bestTarget: CompCluster | null = null;
    let bestJaccard = -1;

    for (const existing of mergedPass1) {
      const jaccard = jaccardSimilarity(existing.coreSet, candidate.coreSet);
      const commonCount = countIntersection(existing.coreSet, candidate.coreSet);
      const sameCarry = existing.mainCarryId === candidate.mainCarryId;
      const sameMainTrait =
        existing.mainTraitId !== null &&
        existing.mainTraitId === candidate.mainTraitId;

      if (
        jaccard >= 0.5 ||
        commonCount >= 5 ||
        (commonCount >= 4 && (sameCarry || sameMainTrait))
      ) {
        if (
          jaccard > bestJaccard ||
          (jaccard === bestJaccard &&
            bestTarget &&
            existing.baseKey.localeCompare(bestTarget.baseKey) < 0)
        ) {
          bestJaccard = jaccard;
          bestTarget = existing;
        }
      }
    }

    if (bestTarget) {
      bestTarget.boards.push(...candidate.boards);
      refreshClusterProfile(bestTarget, cdragon);
    } else {
      mergedPass1.push(candidate);
    }
  }

  // Passagem 2 (Estabilização por centroide canônico de custos 1-5)
  if (mergedPass1.length > 1) {
    const centroids = mergedPass1.map((cl, idx) => ({
      idx,
      coreSet: new Set(cl.coreSet),
      sig: [...cl.coreSet].sort().join(","),
      boards: [] as RiotMatchParticipant[],
    }));

    for (let cIdx = 0; cIdx < mergedPass1.length; cIdx++) {
      const cl = mergedPass1[cIdx];
      for (const board of cl.boards) {
        const boardUnits = new Set(
          (board.units ?? [])
            .map((u) => u.character_id)
            .filter(
              (id) => Boolean(id) && (cdragon.champions[id]?.cost ?? 1) <= 5
            )
            .sort()
        );

        let chosenIdx = cIdx;
        let bestSim = -1;
        let bestSig = centroids[cIdx].sig;

        for (const cent of centroids) {
          const sim = jaccardSimilarity(boardUnits, cent.coreSet);
          if (sim < 0.35) continue;
          if (
            sim > bestSim ||
            (sim === bestSim && cent.sig.localeCompare(bestSig) < 0)
          ) {
            bestSim = sim;
            bestSig = cent.sig;
            chosenIdx = cent.idx;
          }
        }

        centroids[chosenIdx].boards.push(board);
      }
    }

    for (let i = 0; i < mergedPass1.length; i++) {
      mergedPass1[i].boards = centroids[i].boards;
    }
    for (let i = mergedPass1.length - 1; i >= 0; i--) {
      if (mergedPass1[i].boards.length === 0) {
        mergedPass1.splice(i, 1);
      } else {
        refreshClusterProfile(mergedPass1[i], cdragon);
      }
    }
  }

  // Merge Pós-Agrupamento por core_units (Regra 6 de 8, sem exceção de custo 6-7)
  mergedPass1.sort(
    (a, b) =>
      b.boards.length - a.boards.length ||
      [...a.coreSet]
        .sort()
        .join(",")
        .localeCompare([...b.coreSet].sort().join(","))
  );

  const mergedClusters: CompCluster[] = [];
  for (const cand of mergedPass1) {
    let targetCluster: CompCluster | null = null;

    for (const existing of mergedClusters) {
      const commonCore = countIntersection(existing.coreSet, cand.coreSet);
      if (commonCore >= 6) {
        targetCluster = existing;
        break;
      }
    }

    if (targetCluster) {
      targetCluster.boards.push(...cand.boards);
      refreshClusterProfile(targetCluster, cdragon);
    } else {
      mergedClusters.push(cand);
    }
  }

  const nowIso = new Date().toISOString();

  // Build UnitStatsRow[]
  const units: UnitStatsRow[] = [];
  for (const [unitId, u] of unitAccMap.entries()) {
    const { bestItems } = computeBestTrioAndAlts(u.boards);
    units.push({
      unit_id: unitId,
      platform,
      patch,
      games_played: u.games,
      avg_placement: round2(u.placementSum / u.games),
      top4_rate: round2((u.top4 / u.games) * 100),
      win_rate: round2((u.wins / u.games) * 100),
      three_star_rate: round2((u.threeStar / u.games) * 100),
      best_items: bestItems,
      updated_at: nowIso,
    });
  }

  // Build TraitStatsRow[] com corte mínimo de amostra
  const traits: TraitStatsRow[] = [];
  const scopeTotalBoards = Math.max(1, boards.length);
  const minTraitGames =
    scopeTotalBoards >= 500
      ? Math.max(5, Math.floor(scopeTotalBoards * 0.0025))
      : scopeTotalBoards >= 40
      ? 3
      : 1;
  for (const t of traitAccMap.values()) {
    if (t.games < minTraitGames) continue;
    const dominantStyle =
      [...t.styleCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 1;

    traits.push({
      trait_id: t.traitId,
      num_units: t.numUnits,
      style: dominantStyle,
      platform,
      patch,
      games_played: t.games,
      pick_rate: round2((t.games / scopeTotalBoards) * 100),
      avg_placement: round2(t.placementSum / t.games),
      top4_rate: round2((t.top4 / t.games) * 100),
      win_rate: round2((t.wins / t.games) * 100),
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
      patch,
      games_played: it.games,
      avg_placement: round2(it.placementSum / it.games),
      top4_rate: round2((it.top4 / it.games) * 100),
      win_rate: round2((it.wins / it.games) * 100),
      best_holders: bestHolders,
      updated_at: nowIso,
    });
  }

  // Filtro de ruído por corte mínimo de amostra
  const totalBoards = boards.length;
  const minSampleThreshold =
    totalBoards >= 500
      ? Math.max(6, Math.floor(totalBoards * 0.003))
      : totalBoards >= 100
      ? Math.max(3, Math.floor(totalBoards * 0.003))
      : 2;

  const validClusters = mergedClusters.filter(
    (c) => c.boards.length >= minSampleThreshold
  );
  const clustersToBuild =
    validClusters.length > 0 ? validClusters : mergedClusters.slice(0, 20);

  const bayesianC = Math.min(12, Math.max(4, totalBoards * 0.005));
  const usedCompKeys = new Set<string>();
  const compsWithScores: Array<{
    comp: CompStatsRow;
    bayesianAvp: number;
    metaScore: number;
  }> = [];

  for (const cl of clustersToBuild) {
    const games = cl.boards.length;
    let placementSum = 0;
    let top4 = 0;
    let wins = 0;

    const unitMap = new Map<
      string,
      {
        games: number;
        tierSum: number;
        carryCount: number;
        completedItemsSum: number;
        twoPlusItemsGames: number;
        boards: UnitBoardEntry[];
      }
    >();
    const traitMap = new Map<
      string,
      {
        count: number;
        pairCounts: Map<string, { numUnits: number; style: number; count: number }>;
      }
    >();

    for (const p of cl.boards) {
      placementSum += p.placement;
      if (p.placement <= 4) top4 += 1;
      if (p.placement === 1) wins += 1;

      // Usa Set por tabuleiro para não contar cópias duplicadas na frequência (> 100%)
      const seenUnitsInBoard = new Set<string>();
      for (const u of p.units ?? []) {
        const uid = u.character_id;
        if (!uid) continue;
        const completedItems = filterCompletedItems(u.itemNames, cdragon);

        let cu = unitMap.get(uid);
        if (!cu) {
          cu = {
            games: 0,
            tierSum: 0,
            carryCount: 0,
            completedItemsSum: 0,
            twoPlusItemsGames: 0,
            boards: [],
          };
          unitMap.set(uid, cu);
        }
        if (!seenUnitsInBoard.has(uid)) {
          seenUnitsInBoard.add(uid);
          cu.games += 1;
          cu.tierSum += u.tier ?? 1;
        }
        if (uid === cl.mainCarryId) cu.carryCount += 1;
        cu.completedItemsSum += completedItems.length;
        if (completedItems.length >= 2) cu.twoPlusItemsGames += 1;
        cu.boards.push({ placement: p.placement, items: completedItems });
      }

      for (const tr of p.traits ?? []) {
        const activeTier = tr.tier_current ?? tr.style ?? 0;
        if (activeTier <= 0 || tr.style <= 0 || tr.num_units <= 0) continue;
        const prev = traitMap.get(tr.name) ?? {
          count: 0,
          pairCounts: new Map(),
        };
        prev.count += 1;
        const pKey = `${tr.num_units}__${tr.style}`;
        const pair = prev.pairCounts.get(pKey) ?? {
          numUnits: tr.num_units,
          style: tr.style,
          count: 0,
        };
        pair.count += 1;
        prev.pairCounts.set(pKey, pair);
        traitMap.set(tr.name, prev);
      }
    }

    const avp = round2(placementSum / games);
    const top4Rate = round2((top4 / games) * 100);
    const winRate = round2((wins / games) * 100);
    const bayesianAvp = bayesianScore(placementSum, games, bayesianC);
    const metaScore = round3(
      (5.0 - bayesianAvp) * 10 + Math.log10(games + 1) * 1.2
    );

    const allClusterUnits = [...unitMap.entries()].map(([unitId, cu]) => {
      const frequency = round2(Math.min(100, (cu.games / games) * 100));
      const avgItems = cu.completedItemsSum / cu.games;
      const itemizedRate = cu.twoPlusItemsGames / cu.games;
      const isCarry = unitId === cl.mainCarryId || cu.carryCount > 0;
      const qualifiesHolder = avgItems >= 1.4 || itemizedRate >= 0.4;

      return {
        unitId,
        cu,
        frequency,
        avgTier: round2(cu.tierSum / cu.games),
        isCarry,
        avgItems: round2(avgItems),
        itemizedRate: round2(itemizedRate),
        qualifiesHolder,
        cost: cdragon.champions[unitId]?.cost ?? 1,
      };
    });

    const baseQualified = allClusterUnits
      .filter((u) => u.cost <= 5 && (u.frequency >= 30 || u.isCarry))
      .sort((a, b) => b.frequency - a.frequency);
    const baseRemaining = allClusterUnits
      .filter(
        (u) =>
          u.cost <= 5 &&
          !baseQualified.some((q) => q.unitId === u.unitId)
      )
      .sort((a, b) => b.frequency - a.frequency);
    const basePool = [...baseQualified, ...baseRemaining];
    const capFallback = allClusterUnits
      .filter((u) => u.cost >= 6 && (u.frequency >= 30 || u.isCarry))
      .sort((a, b) => b.frequency - a.frequency);

    const candidateUnits = (
      basePool.length >= 8 ? basePool : [...basePool, ...capFallback]
    ).slice(0, 8);

    // Calcular Melhorias de Fim de Jogo (campeões custo >= 6 no cluster)
    const upgradeMap = new Map<
      string,
      { games: number; sum: number; top4: number; wins: number }
    >();
    for (const p of cl.boards) {
      const seenCaps = new Set<string>();
      for (const u of p.units ?? []) {
        const uid = u.character_id;
        if (!uid || seenCaps.has(uid)) continue;
        if ((cdragon.champions[uid]?.cost ?? 1) < 6) continue;
        seenCaps.add(uid);
        const prev = upgradeMap.get(uid) ?? {
          games: 0,
          sum: 0,
          top4: 0,
          wins: 0,
        };
        prev.games += 1;
        prev.sum += p.placement;
        if (p.placement <= 4) prev.top4 += 1;
        if (p.placement === 1) prev.wins += 1;
        upgradeMap.set(uid, prev);
      }
    }
    const minUpgradeGames = Math.max(10, Math.floor(games * 0.03));
    const lateGameUpgrades: LateGameUpgrade[] = [...upgradeMap.entries()]
      .filter(([, v]) => v.games >= minUpgradeGames)
      .map(([character_id, v]) => {
        const uAvp = round2(v.sum / v.games);
        return {
          character_id,
          games: v.games,
          avg_placement: uAvp,
          top4_rate: round2((v.top4 / v.games) * 100),
          win_rate: round2((v.wins / v.games) * 100),
          delta: round2(uAvp - avp),
        };
      })
      .sort((a, b) => b.games - a.games || a.avg_placement - b.avg_placement)
      .slice(0, 4);

    const coreIds = new Set(candidateUnits.map((u) => u.unitId));
    const flexUnits: CompCoreUnit[] = allClusterUnits
      .filter(
        (u) =>
          !coreIds.has(u.unitId) &&
          u.cost <= 5 &&
          u.frequency >= 10 &&
          u.frequency <= 45
      )
      .sort((a, b) => {
        if (b.frequency !== a.frequency) return b.frequency - a.frequency;
        return b.cost - a.cost;
      })
      .slice(0, 3)
      .map((u) => ({
        unit_id: u.unitId,
        frequency: u.frequency,
        avg_tier: u.avgTier,
        is_carry: false,
        is_item_holder: false,
        is_flex: true,
        best_items: [],
        alt_items: [],
      }));

    // Mantém lógica intacta: até 3 Item Holders por comp
    const topHolderIds = new Set(
      candidateUnits
        .filter((u) => u.qualifiesHolder)
        .sort((a, b) => {
          if (b.avgItems !== a.avgItems) return b.avgItems - a.avgItems;
          if (b.itemizedRate !== a.itemizedRate)
            return b.itemizedRate - a.itemizedRate;
          return b.cost - a.cost;
        })
        .slice(0, 3)
        .map((u) => u.unitId)
    );

    const rawUnits: CompCoreUnit[] = candidateUnits
      .map((u) => {
        const isItemHolder = topHolderIds.has(u.unitId);
        const { bestItems, altItems } = isItemHolder
          ? computeBestTrioAndAlts(u.cu.boards)
          : { bestItems: [], altItems: [] };

        return {
          unit_id: u.unitId,
          frequency: u.frequency,
          avg_tier: u.avgTier,
          is_carry: u.isCarry,
          is_item_holder: isItemHolder,
          avg_items: u.avgItems,
          itemized_rate: u.itemizedRate,
          best_items: bestItems,
          alt_items: altItems,
        };
      })
      .sort((a, b) => {
        const holderDiff =
          Number(Boolean(b.is_item_holder)) - Number(Boolean(a.is_item_holder));
        if (holderDiff !== 0) return holderDiff;
        const costA = cdragon.champions[a.unit_id]?.cost ?? 1;
        const costB = cdragon.champions[b.unit_id]?.cost ?? 1;
        if (costB !== costA) return costB - costA;
        return b.frequency - a.frequency;
      });

    const coreUnits = [
      ...assignHexPositions(rawUnits, cdragon),
      ...flexUnits,
    ];

    // Regra de Consistência: unidadesNoElenco (core_units + Emblemas BiS) vs. unidadesDasPartidas
    const traitApiByName = new Map<string, string>();
    for (const tr of Object.values(cdragon.traits)) {
      traitApiByName.set(tr.name.toLowerCase(), tr.apiName);
    }

    const rosterTraitCounts = new Map<string, number>();
    for (const u of rawUnits) {
      // 1. Traits nativas do campeão
      for (const trName of cdragon.champions[u.unit_id]?.traits ?? []) {
        const traitId = traitApiByName.get(trName.toLowerCase()) ?? trName;
        rosterTraitCounts.set(
          traitId,
          (rosterTraitCounts.get(traitId) ?? 0) + 1
        );
      }

      // 2. Emblemas equipados nos BiS (best_items) de core_units
      for (const itemId of u.best_items ?? []) {
        const itemInfo = resolveItem(itemId, cdragon.items);
        if (!itemInfo) continue;

        const matchedEmblemTraits = new Set<string>();
        for (const at of itemInfo.associatedTraits ?? []) {
          const atName = cdragon.traits[at]?.name?.toLowerCase();
          const resolvedId =
            (atName ? traitApiByName.get(atName) : undefined) ?? at;
          matchedEmblemTraits.add(resolvedId);
        }

        if (matchedEmblemTraits.size === 0) {
          const itemNameLower = itemInfo.name.toLowerCase();
          if (
            itemNameLower.includes("emblema") ||
            itemNameLower.includes("emblem")
          ) {
            for (const [trNameLower, trApiId] of traitApiByName.entries()) {
              if (itemNameLower.includes(trNameLower)) {
                matchedEmblemTraits.add(trApiId);
              }
            }
          }
        }

        for (const traitId of matchedEmblemTraits) {
          rosterTraitCounts.set(
            traitId,
            (rosterTraitCounts.get(traitId) ?? 0) + 1
          );
        }
      }
    }

    const resolveStyleForCount = (
      traitId: string,
      numUnits: number,
      fallbackStyle: number
    ): number => {
      const effects = cdragon.traits[traitId]?.effects ?? [];
      const matched =
        effects.find(
          (e) => numUnits >= e.minUnits && numUnits <= e.maxUnits
        ) ??
        [...effects]
          .filter((e) => numUnits >= e.minUnits)
          .sort((a, b) => b.minUnits - a.minUnits)[0];
      return matched?.style ?? fallbackStyle;
    };

    const coreTraits: CompCoreTrait[] = [...rosterTraitCounts.entries()]
      .map(([traitId, unidadesNoElenco]) => {
        const stats = traitMap.get(traitId);
        const modePair = stats
          ? [...stats.pairCounts.values()].sort((a, b) => {
              if (b.count !== a.count) return b.count - a.count;
              if (b.style !== a.style) return b.style - a.style;
              return b.numUnits - a.numUnits;
            })[0]
          : undefined;

        const unidadesDasPartidas = modePair?.numUnits;
        const isStarCountTrait =
          traitId === "DA_KDA19" || /kda/i.test(traitId);

        const numUnits = isStarCountTrait
          ? unidadesDasPartidas ?? 0
          : unidadesNoElenco;

        const style = resolveStyleForCount(
          traitId,
          numUnits,
          isStarCountTrait ? modePair?.style ?? 0 : 0
        );

        return {
          trait_id: traitId,
          num_units: numUnits,
          style,
        };
      })
      .filter((t) => t.num_units > 0 && t.style > 0)
      .sort((a, b) => {
        if (b.style !== a.style) return b.style - a.style;
        return b.num_units - a.num_units;
      })
      .slice(0, 6);

    const mainTraitId = coreTraits[0]?.trait_id ?? cl.mainTraitId;
    const traitName = mainTraitId
      ? cdragon.traits[mainTraitId]?.name ?? mainTraitId
      : "Flex";

    // Carry do nome estritamente selecionado dentre os 8 core_units finais (priorizando custo 1-5)
    const baseRawUnits = rawUnits.filter(
      (u) => (cdragon.champions[u.unit_id]?.cost ?? 1) <= 5
    );
    const namingPool = baseRawUnits.length > 0 ? baseRawUnits : rawUnits;
    const nameCarryUnit =
      namingPool.find((u) => u.unit_id === cl.mainCarryId) ??
      namingPool.find((u) => u.is_item_holder) ??
      namingPool[0] ??
      rawUnits[0];
    const nameCarryId = nameCarryUnit?.unit_id ?? cl.mainCarryId;
    const carryName =
      cdragon.champions[nameCarryId]?.name ?? nameCarryId;

    let compKey = slugifyKey(`${mainTraitId ?? "flex"}_${nameCarryId}`);
    if (usedCompKeys.has(compKey)) {
      let suffix = 2;
      while (usedCompKeys.has(`${compKey}-${suffix}`)) suffix += 1;
      compKey = `${compKey}-${suffix}`;
    }
    usedCompKeys.add(compKey);

    compsWithScores.push({
      comp: {
        comp_key: compKey,
        name: `${traitName} ${carryName}`,
        platform,
        patch,
        tier: "C",
        meta_score: metaScore,
        games_played: games,
        avg_placement: avp,
        top4_rate: top4Rate,
        win_rate: winRate,
        core_units: coreUnits,
        core_traits: coreTraits,
        late_game_upgrades: lateGameUpgrades,
        updated_at: nowIso,
      },
      bayesianAvp,
      metaScore,
    });
  }

  // Desambiguação automática de nomes repetidos
  const byName = new Map<string, typeof compsWithScores>();
  for (const item of compsWithScores) {
    const list = byName.get(item.comp.name) ?? [];
    list.push(item);
    byName.set(item.comp.name, list);
  }
  for (const [, group] of byName.entries()) {
    if (group.length <= 1) continue;
    const unitPresence = new Map<string, number>();
    for (const item of group) {
      for (const u of item.comp.core_units.filter((x) => !x.is_flex)) {
        unitPresence.set(u.unit_id, (unitPresence.get(u.unit_id) ?? 0) + 1);
      }
    }
    for (const item of group) {
      const candidates = item.comp.core_units
        .filter((x) => !x.is_flex)
        .sort((a, b) => {
          const presA = unitPresence.get(a.unit_id) ?? 0;
          const presB = unitPresence.get(b.unit_id) ?? 0;
          if (presA !== presB) return presA - presB;
          const costA = cdragon.champions[a.unit_id]?.cost ?? 1;
          const costB = cdragon.champions[b.unit_id]?.cost ?? 1;
          if (costB !== costA) return costB - costA;
          if (b.frequency !== a.frequency) return b.frequency - a.frequency;
          return a.unit_id.localeCompare(b.unit_id);
        });
      const distinct = candidates[0];
      if (distinct) {
        const distinctName =
          cdragon.champions[distinct.unit_id]?.name ?? distinct.unit_id;
        item.comp.name = `${item.comp.name} (${distinctName})`;
      }
    }
  }

  const comps = assignPercentileTiers(compsWithScores);

  return { comps, units, items, traits };
}

export function aggregateMatchesInMemory(
  rows: MatchRow[],
  cdragon: CDragonSetData,
  platform = "global",
  patch = "all"
) {
  const sortedRows = [...rows].sort((a, b) =>
    a.match_id.localeCompare(b.match_id)
  );
  const boards: Array<{ participant: RiotMatchParticipant }> = [];
  for (const row of sortedRows) {
    const sortedParticipants = [...(row.participants ?? [])].sort((a, b) =>
      (a.puuid ?? "").localeCompare(b.puuid ?? "")
    );
    for (const participant of sortedParticipants) {
      boards.push({ participant });
    }
  }
  return aggregateScope(boards, platform, patch, cdragon);
}

export interface AggregationResult {
  setNumber: number;
  matchesProcessed: number;
  platformsUpdated: string[];
  compsCount: number;
  unitsCount: number;
  itemsCount: number;
  traitsCount: number;
}

export async function runAggregation(): Promise<AggregationResult> {
  const supabase = getSupabaseAdmin();
  const cdragon = await getCDragonData();
  const targetSet = cdragon.setNumber;

  const rows: MatchRow[] = [];
  const PAGE_SIZE = 1000;
  const MAX_MATCHES = 5000;

  for (let offset = 0; offset < MAX_MATCHES; offset += PAGE_SIZE) {
    const { data: matchRows, error } = await supabase
      .from("matches")
      .select("match_id, platform, tft_set_number, game_version, participants")
      .eq("tft_set_number", targetSet)
      .order("game_datetime", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) {
      throw new Error(`Erro ao ler partidas para agregação: ${error.message}`);
    }

    const page = (matchRows ?? []) as MatchRow[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  if (rows.length === 0) {
    return {
      setNumber: targetSet,
      matchesProcessed: 0,
      platformsUpdated: [],
      compsCount: 0,
      unitsCount: 0,
      itemsCount: 0,
      traitsCount: 0,
    };
  }

  type BoardEntry = { participant: RiotMatchParticipant };
  const boardsByPlatformPatch = new Map<string, Map<string, BoardEntry[]>>();
  const patchesSet = new Set<string>();

  const pushBoard = (platform: string, patch: string, board: BoardEntry) => {
    let byPatch = boardsByPlatformPatch.get(platform);
    if (!byPatch) {
      byPatch = new Map<string, BoardEntry[]>();
      boardsByPlatformPatch.set(platform, byPatch);
    }
    let list = byPatch.get(patch);
    if (!list) {
      list = [];
      byPatch.set(patch, list);
    }
    list.push(board);
  };

  // Ordenação determinística obrigatória na entrada (match_id ASC, puuid ASC)
  rows.sort((a, b) => a.match_id.localeCompare(b.match_id));

  for (const row of rows) {
    const plat = row.platform.toLowerCase();
    const rawVersion =
      row.game_version ??
      (row as { info?: { game_version?: string } }).info?.game_version ??
      (row as { raw_data?: { info?: { game_version?: string } } }).raw_data
        ?.info?.game_version;
    const patch = extractPatch(rawVersion);
    patchesSet.add(patch);
    const sortedParticipants = [...(row.participants ?? [])].sort((a, b) =>
      (a.puuid ?? "").localeCompare(b.puuid ?? "")
    );
    for (const p of sortedParticipants) {
      const board: BoardEntry = { participant: p };
      pushBoard("global", "all", board);
      pushBoard("global", patch, board);
      pushBoard(plat, "all", board);
      pushBoard(plat, patch, board);
    }
  }

  const allComps: CompStatsRow[] = [];
  const allUnits: UnitStatsRow[] = [];
  const allItems: ItemStatsRow[] = [];
  const allTraits: TraitStatsRow[] = [];
  const platformsUpdated: string[] = [];

  for (const [platform, byPatch] of boardsByPlatformPatch.entries()) {
    platformsUpdated.push(platform);
    for (const [patch, boards] of byPatch.entries()) {
      const agg = aggregateScope(boards, platform, patch, cdragon);
      allComps.push(...agg.comps);
      allUnits.push(...agg.units);
      allItems.push(...agg.items);
      allTraits.push(...agg.traits);
    }
  }

  await supabase.from("comp_stats").delete().neq("id", 0);
  await supabase.from("unit_stats").delete().neq("id", 0);
  await supabase.from("item_stats").delete().neq("id", 0);
  await supabase.from("trait_stats").delete().neq("id", 0);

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

  await chunkUpsert("comp_stats", allComps, "comp_key,platform,patch");
  await chunkUpsert("unit_stats", allUnits, "unit_id,platform,patch");
  await chunkUpsert("item_stats", allItems, "item_id,platform,patch");
  await chunkUpsert("trait_stats", allTraits, "trait_id,num_units,platform,patch");

  return {
    setNumber: targetSet,
    matchesProcessed: rows.length,
    platformsUpdated,
    compsCount: allComps.length,
    unitsCount: allUnits.length,
    itemsCount: allItems.length,
    traitsCount: allTraits.length,
  };
}
