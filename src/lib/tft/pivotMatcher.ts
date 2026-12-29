import { normalizeComponentId, resolveItem } from "@/lib/cdragon/assets";
import type { CDragonSetData, CompStatsRow } from "@/types/tft";

export type UserHolderRole =
  | "Core da Comp"
  | "Item Holder"
  | "Ponte de Sinergia";

export interface BestItemHolderInfo {
  championId: string;
  targetCarryId: string;
  sharedItems: string[];
  reason: string;
}

export interface UserHolderMatchInfo {
  championId: string;
  role: UserHolderRole;
}

export interface PivotMatchResult {
  matchScore: number; // 0..100
  matchedComponentsCount: number;
  bestItemHolder: BestItemHolderInfo | null;
  userHolderMatch: UserHolderMatchInfo | null;
}

function normalizeItemBase(id: string): string {
  return normalizeComponentId(id);
}

export function findBestItemHolderForComp(
  comp: CompStatsRow,
  unitBestItems: Record<string, string[]>,
  cdragon: CDragonSetData
): BestItemHolderInfo | null {
  const roster = (comp.core_units ?? []).filter((u) => !u.is_flex);
  if (roster.length === 0) return null;

  const targetCarry =
    roster.find((u) => u.is_carry) ??
    roster.find((u) => u.is_item_holder || u.best_items.length > 0) ??
    roster[0];

  if (!targetCarry) return null;

  const carryChamp = cdragon.champions[targetCarry.unit_id];
  const carryRange = carryChamp?.stats?.range ?? 3;
  const carryItems = [
    ...(targetCarry.best_items ?? []),
    ...(targetCarry.alt_items ?? []),
  ];
  const carryItemBases = new Set(carryItems.map(normalizeItemBase));

  const compTraitNames = comp.core_traits
    .slice(0, 3)
    .map((t) => (cdragon.traits[t.trait_id]?.name ?? t.trait_id).toLowerCase());
  const topTraitName = compTraitNames[0] ?? "";

  let bestCandidate: {
    id: string;
    score: number;
    sharedItems: string[];
    reason: string;
  } | null = null;

  for (const champ of Object.values(cdragon.champions)) {
    if (champ.cost < 1 || champ.cost > 3) continue;
    if (champ.apiName === targetCarry.unit_id && champ.cost >= 3) {
      // Se o carry já é custo 3, ainda preferimos um custo 1-2 como holder inicial se houver
      continue;
    }

    const holderBest = unitBestItems[champ.apiName] ?? [];
    const sharedItems: string[] = [];
    for (const hItem of holderBest) {
      if (carryItemBases.has(normalizeItemBase(hItem))) {
        sharedItems.push(hItem);
      }
    }

    const holderRange = champ.stats?.range ?? 1;
    const isCarryRanged = carryRange >= 3;
    const isHolderRanged = holderRange >= 3;

    let score = 0;
    let reason = "";

    // 1. Sobreposição de Itens BiS (peso alto)
    score += sharedItems.length * 32;

    // 2. Ponte de Sinergia (peso médio)
    const champTraitsLower = champ.traits.map((t) => t.toLowerCase());
    const sharesTopTrait =
      topTraitName !== "" && champTraitsLower.includes(topTraitName);
    const sharedTraitsCount = champTraitsLower.filter((t) =>
      compTraitNames.includes(t)
    ).length;

    if (sharesTopTrait) score += 22;
    else if (sharedTraitsCount > 0) score += 14 * sharedTraitsCount;

    // 3. Compatibilidade de Alcance / Papel
    if (isCarryRanged === isHolderRanged) {
      score += 14;
    } else if (sharedItems.length === 0) {
      // Evita sugerir tank melee para carregar itens de carry ranged sem sobreposição
      score -= 18;
    }

    // Leve preferência por custo 1-2 no early game
    if (champ.cost <= 2) score += 5;

    if (sharedItems.length > 0 && sharedTraitsCount > 0) {
      reason = "Mesmos itens BiS + sinergia";
    } else if (sharedItems.length > 0) {
      reason = "Mesmos itens BiS";
    } else if (sharedTraitsCount > 0) {
      reason = "Ponte de sinergia";
    } else {
      reason = isCarryRanged ? "Carry ranged inicial" : "Frontline inicial";
    }

    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = {
        id: champ.apiName,
        score,
        sharedItems:
          sharedItems.length > 0
            ? sharedItems.slice(0, 3)
            : targetCarry.best_items.slice(0, 2),
        reason,
      };
    }
  }

  if (!bestCandidate) return null;

  return {
    championId: bestCandidate.id,
    targetCarryId: targetCarry.unit_id,
    sharedItems: bestCandidate.sharedItems,
    reason: bestCandidate.reason,
  };
}

export function evaluateCompPivot(
  comp: CompStatsRow,
  selectedComponentsMap: Record<string, number>,
  selectedEarlyUnits: string[],
  unitBestItems: Record<string, string[]>,
  cdragon: CDragonSetData
): PivotMatchResult {
  const bestItemHolder = findBestItemHolderForComp(
    comp,
    unitBestItems,
    cdragon
  );

  const activeCompEntries = Object.entries(selectedComponentsMap).filter(
    ([, count]) => count > 0
  );
  const totalSelectedComponents = activeCompEntries.reduce(
    (sum, [, c]) => sum + c,
    0
  );
  const hasComponents = totalSelectedComponents > 0;
  const hasUnits = selectedEarlyUnits.length > 0;

  // Avalia match de componentes (0..100)
  let componentScore = 0;
  let matchedComponentsCount = 0;

  if (hasComponents) {
    const normalizedPool: Record<string, number> = {};
    for (const [id, count] of activeCompEntries) {
      const base = normalizeComponentId(id);
      normalizedPool[base] = (normalizedPool[base] ?? 0) + count;
    }

    const remainingPool = { ...normalizedPool };
    const matchedTypes = new Set<string>();
    let craftableFullItems = 0;
    let partialHits = 0;

    const holders = comp.core_units.filter(
      (u) => !u.is_flex && (u.is_item_holder || u.best_items.length > 0)
    );

    for (const u of holders) {
      for (const itemId of u.best_items) {
        const info = resolveItem(itemId, cdragon.items);
        const recipe = info?.composition ?? [];
        if (recipe.length !== 2) continue;

        const c1 = normalizeComponentId(recipe[0]);
        const c2 = normalizeComponentId(recipe[1]);

        if (c1 === c2) {
          if ((remainingPool[c1] ?? 0) >= 2) {
            remainingPool[c1] -= 2;
            craftableFullItems += 1;
            matchedTypes.add(c1);
          } else if ((remainingPool[c1] ?? 0) >= 1) {
            remainingPool[c1] -= 1;
            partialHits += 1;
            matchedTypes.add(c1);
          }
        } else {
          const has1 = (remainingPool[c1] ?? 0) >= 1;
          const has2 = (remainingPool[c2] ?? 0) >= 1;
          if (has1 && has2) {
            remainingPool[c1] -= 1;
            remainingPool[c2] -= 1;
            craftableFullItems += 1;
            matchedTypes.add(c1);
            matchedTypes.add(c2);
          } else if (has1) {
            remainingPool[c1] -= 1;
            partialHits += 1;
            matchedTypes.add(c1);
          } else if (has2) {
            remainingPool[c2] -= 1;
            partialHits += 1;
            matchedTypes.add(c2);
          }
        }
      }
    }

    matchedComponentsCount = matchedTypes.size;
    const usedCount = craftableFullItems * 2 + partialHits;
    const utilizationRatio = Math.min(1, usedCount / totalSelectedComponents);
    const fullItemBonus = Math.min(0.25, craftableFullItems * 0.12);
    componentScore = Math.min(
      100,
      Math.round(utilizationRatio * 80 + fullItemBonus * 100)
    );
  }

  // Avalia match de campeões iniciais (0..100)
  let unitScore = 0;
  let userHolderMatch: UserHolderMatchInfo | null = null;

  if (hasUnits) {
    const coreIds = new Set(
      comp.core_units.filter((u) => !u.is_flex).map((u) => u.unit_id)
    );
    const compTraitNames = new Set(
      comp.core_traits
        .slice(0, 3)
        .map((t) =>
          (cdragon.traits[t.trait_id]?.name ?? t.trait_id).toLowerCase()
        )
    );

    const targetCarry =
      comp.core_units.find((u) => u.is_carry) ?? comp.core_units[0];
    const carryItemBases = new Set(
      (targetCarry?.best_items ?? []).map(normalizeItemBase)
    );

    let totalUnitPoints = 0;
    let bestRolePriority = 0;

    for (const uid of selectedEarlyUnits) {
      const champ = cdragon.champions[uid];
      const isCore = coreIds.has(uid);
      const isBestHolder = bestItemHolder?.championId === uid;
      const sharesBiS = (unitBestItems[uid] ?? []).some((it) =>
        carryItemBases.has(normalizeItemBase(it))
      );
      const sharesTrait = (champ?.traits ?? []).some((tr) =>
        compTraitNames.has(tr.toLowerCase())
      );

      if (isCore) {
        totalUnitPoints += 100;
        if (bestRolePriority < 3) {
          bestRolePriority = 3;
          userHolderMatch = { championId: uid, role: "Core da Comp" };
        }
      } else if (isBestHolder || sharesBiS) {
        totalUnitPoints += 85;
        if (bestRolePriority < 2) {
          bestRolePriority = 2;
          userHolderMatch = { championId: uid, role: "Item Holder" };
        }
      } else if (sharesTrait) {
        totalUnitPoints += 55;
        if (bestRolePriority < 1) {
          bestRolePriority = 1;
          userHolderMatch = { championId: uid, role: "Ponte de Sinergia" };
        }
      }
    }

    unitScore = Math.min(
      100,
      Math.round(totalUnitPoints / selectedEarlyUnits.length)
    );
  }

  let matchScore = 0;
  if (hasComponents && hasUnits) {
    matchScore = Math.round(componentScore * 0.55 + unitScore * 0.45);
  } else if (hasComponents) {
    matchScore = componentScore;
  } else if (hasUnits) {
    matchScore = unitScore;
  }

  return {
    matchScore,
    matchedComponentsCount,
    bestItemHolder,
    userHolderMatch,
  };
}
