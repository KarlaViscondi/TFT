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

export interface CraftableItemInfo {
  itemId: string;
  targetCarryId: string;
  holderId: string | null;
  isDirectEquip: boolean;
  isBiS: boolean;
  recipe: [string, string];
}

export interface AlmostCraftableItemInfo {
  itemId: string;
  haveComponentId: string;
  missingComponentId: string;
  targetCarryId: string;
}

export interface UnitProgressInfo {
  ownedCoreCount: number;
  totalCoreCount: number;
  ownedUnitIds: string[];
  missingKeyUnits: string[];
}

export interface PivotMatchResult {
  matchScore: number; // 0..100
  matchedComponentsCount: number;
  bestItemHolder: BestItemHolderInfo | null;
  userHolderMatch: UserHolderMatchInfo | null;
  craftableNow: CraftableItemInfo[];
  almostCraftable: AlmostCraftableItemInfo[];
  unitProgress: UnitProgressInfo | null;
}

const TANK_COMPONENTS = new Set([
  "chainvest",
  "negatroncloak",
  "giantsbelt",
]);

function isTankItem(
  itemId: string,
  recipe: string[]
): boolean {
  if (
    recipe.length === 2 &&
    TANK_COMPONENTS.has(normalizeComponentId(recipe[0])) &&
    TANK_COMPONENTS.has(normalizeComponentId(recipe[1]))
  ) {
    return true;
  }
  return /warmog|gargoyle|bramble|dragonclaw|sunfire|steadfast|evenshroud|protectorsvow|redemption|spiritvisage|crownguard|adaptivehelm/i.test(
    itemId
  );
}

export function findBestHolderForCarry(
  targetCarryId: string,
  itemId: string,
  comp: CompStatsRow,
  unitBestItems: Record<string, string[]>,
  cdragon: CDragonSetData,
  selectedEarlyUnits: string[]
): { holderId: string | null; isDirectEquip: boolean } {
  const carryChamp = cdragon.champions[targetCarryId];
  const carryCost = carryChamp?.cost ?? 4;

  // 1. Se o dono real já está na mão do usuário ou tem custo <= 3, equipa direto nele
  if (selectedEarlyUnits.includes(targetCarryId) || carryCost <= 3) {
    return { holderId: targetCarryId, isDirectEquip: true };
  }

  // 2. Para custo >= 4, busca um holder custo 1-3 compatível com o item/carry
  const targetUnit = comp.core_units.find((u) => u.unit_id === targetCarryId);
  const carryItemBases = new Set(
    [
      ...(targetUnit?.best_items ?? []),
      ...(targetUnit?.alt_items ?? []),
      itemId,
    ].map(normalizeItemBase)
  );
  const targetItemBase = normalizeItemBase(itemId);

  const info = resolveItem(itemId, cdragon.items);
  const recipe = info?.composition ?? [];
  const carryRange = carryChamp?.stats?.range ?? 3;
  const requireMelee = carryRange <= 2 || isTankItem(itemId, recipe);

  const compTraitNames = new Set(
    comp.core_traits
      .slice(0, 3)
      .map((t) => (cdragon.traits[t.trait_id]?.name ?? t.trait_id).toLowerCase())
  );
  const earlySet = new Set(selectedEarlyUnits);
  const compEarlySet = new Set(
    comp.core_units
      .filter((u) => !u.is_flex && (cdragon.champions[u.unit_id]?.cost ?? 4) <= 3)
      .map((u) => u.unit_id)
  );

  let bestId: string | null = null;
  let bestScore = -1;

  for (const champ of Object.values(cdragon.champions)) {
    if (champ.cost < 1 || champ.cost > 3) continue;

    // Compatibilidade de papel (range) obrigatória
    const holderRange = champ.stats?.range ?? 1;
    if (requireMelee && holderRange > 2) continue;
    if (!requireMelee && holderRange <= 2) continue;

    // Compatibilidade real com o item ou com os BiS do carry (obrigatória)
    const holderBest = unitBestItems[champ.apiName] ?? [];
    const holderBases = holderBest.map(normalizeItemBase);
    const hasExactItem = holderBases.includes(targetItemBase);
    const sharedCount = holderBases.filter((b) => carryItemBases.has(b)).length;

    if (!hasExactItem && sharedCount === 0) continue;

    let score = sharedCount * 25 + (hasExactItem ? 30 : 0);
    if (earlySet.has(champ.apiName)) score += 40;
    else if (compEarlySet.has(champ.apiName)) score += 20;

    const sharesTrait = champ.traits.some((tr) =>
      compTraitNames.has(tr.toLowerCase())
    );
    if (sharesTrait) score += 15;

    if (score > bestScore) {
      bestScore = score;
      bestId = champ.apiName;
    }
  }

  return { holderId: bestId, isDirectEquip: false };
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

  // Avalia match de componentes (0..100) com 3 fatores:
  // 1) Aproveitamento dos selecionados (base 40 pts)
  // 2) Demanda / repetição na comp (até 35 pts)
  // 3) Peso do Carry Principal (até 25 pts)
  let componentScore = 0;
  let matchedComponentsCount = 0;

  const craftableNow: CraftableItemInfo[] = [];
  const almostCraftable: AlmostCraftableItemInfo[] = [];

  if (hasComponents) {
    const selectedCounts: Record<string, number> = {};
    for (const [id, count] of activeCompEntries) {
      const base = normalizeComponentId(id);
      selectedCounts[base] = (selectedCounts[base] ?? 0) + count;
    }

    const remainingPool = { ...selectedCounts };
    const matchedTypes = new Set<string>();
    let usedFromHand = 0;
    let totalMatchesInComp = 0;
    let carryMatches = 0;

    const holders = comp.core_units.filter(
      (u) => !u.is_flex && (u.is_item_holder || u.best_items.length > 0)
    );
    const primaryCarryId =
      holders.find((u) => u.is_carry)?.unit_id ?? holders[0]?.unit_id;
    const orderedHolders = [...holders].sort(
      (a, b) =>
        Number(b.unit_id === primaryCarryId) -
        Number(a.unit_id === primaryCarryId)
    );

    for (const u of orderedHolders) {
      const isPrimaryCarry = u.unit_id === primaryCarryId;
      for (const itemId of u.best_items) {
        const info = resolveItem(itemId, cdragon.items);
        const recipe = info?.composition ?? [];
        if (recipe.length !== 2) continue;

        const c1 = normalizeComponentId(recipe[0]);
        const c2 = normalizeComponentId(recipe[1]);

        // Demanda total na comp (quantas vezes os componentes selecionados aparecem nas receitas)
        if ((selectedCounts[c1] ?? 0) > 0) {
          totalMatchesInComp += 1;
          matchedTypes.add(c1);
          if (isPrimaryCarry) carryMatches += 1;
        }
        if ((selectedCounts[c2] ?? 0) > 0) {
          totalMatchesInComp += 1;
          matchedTypes.add(c2);
          if (isPrimaryCarry) carryMatches += 1;
        }

        // Aproveitamento do pool na mão
        if ((remainingPool[c1] ?? 0) >= 1) {
          remainingPool[c1] -= 1;
          usedFromHand += 1;
        }
        if ((remainingPool[c2] ?? 0) >= 1) {
          remainingPool[c2] -= 1;
          usedFromHand += 1;
        }
      }
    }

    // Simulação multiset para craftableNow (BiS primeiro, depois Substitutos)
    const craftPool = { ...selectedCounts };
    const craftableKeys = new Set<string>();

    const tryCraftItem = (
      itemId: string,
      targetCarryId: string,
      isBiS: boolean
    ) => {
      const info = resolveItem(itemId, cdragon.items);
      const recipe = info?.composition ?? [];
      if (recipe.length !== 2) return;
      const c1 = normalizeComponentId(recipe[0]);
      const c2 = normalizeComponentId(recipe[1]);
      const needC1 = c1 === c2 ? 2 : 1;
      if (
        (craftPool[c1] ?? 0) >= needC1 &&
        (c1 === c2 || (craftPool[c2] ?? 0) >= 1)
      ) {
        craftPool[c1] -= needC1;
        if (c1 !== c2) craftPool[c2] -= 1;
        const { holderId, isDirectEquip } = findBestHolderForCarry(
          targetCarryId,
          itemId,
          comp,
          unitBestItems,
          cdragon,
          selectedEarlyUnits
        );
        craftableNow.push({
          itemId,
          targetCarryId,
          holderId,
          isDirectEquip,
          isBiS,
          recipe: [recipe[0], recipe[1]],
        });
        craftableKeys.add(`${targetCarryId}:${normalizeItemBase(itemId)}`);
      }
    };

    for (const u of orderedHolders) {
      for (const itemId of u.best_items) {
        tryCraftItem(itemId, u.unit_id, true);
      }
    }
    for (const u of orderedHolders) {
      for (const itemId of u.alt_items ?? []) {
        if (craftableKeys.has(`${u.unit_id}:${normalizeItemBase(itemId)}`)) {
          continue;
        }
        tryCraftItem(itemId, u.unit_id, false);
      }
    }

    // Até 3 itens BiS onde falta apenas 1 componente
    const almostSeen = new Set<string>();
    for (const u of orderedHolders) {
      for (const itemId of u.best_items) {
        if (almostCraftable.length >= 3) break;
        const baseItem = normalizeItemBase(itemId);
        if (
          craftableKeys.has(`${u.unit_id}:${baseItem}`) ||
          almostSeen.has(baseItem)
        ) {
          continue;
        }
        const info = resolveItem(itemId, cdragon.items);
        const recipe = info?.composition ?? [];
        if (recipe.length !== 2) continue;

        const c1 = normalizeComponentId(recipe[0]);
        const c2 = normalizeComponentId(recipe[1]);
        const has1 = (selectedCounts[c1] ?? 0) >= 1;
        const has2 = (selectedCounts[c2] ?? 0) >= 1;

        if (c1 !== c2 && has1 !== has2) {
          almostSeen.add(baseItem);
          almostCraftable.push({
            itemId,
            haveComponentId: has1 ? recipe[0] : recipe[1],
            missingComponentId: has1 ? recipe[1] : recipe[0],
            targetCarryId: u.unit_id,
          });
        }
      }
      if (almostCraftable.length >= 3) break;
    }

    matchedComponentsCount = matchedTypes.size;
    if (matchedComponentsCount > 0) {
      const utilizationRatio = Math.min(1, usedFromHand / totalSelectedComponents);
      const utilizationPts = utilizationRatio * 40;
      const demandPts = Math.min(35, totalMatchesInComp * 10);
      const carryPts = Math.min(25, carryMatches * 12);
      componentScore = Math.min(
        100,
        Math.round(utilizationPts + demandPts + carryPts)
      );
    }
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

  let unitProgress: UnitProgressInfo | null = null;
  if (hasUnits) {
    const coreRoster = comp.core_units.filter((u) => !u.is_flex);
    const ownedSet = new Set(selectedEarlyUnits);
    const ownedUnitIds = coreRoster
      .filter((u) => ownedSet.has(u.unit_id))
      .map((u) => u.unit_id);
    const missingKeyUnits = coreRoster
      .filter((u) => !ownedSet.has(u.unit_id))
      .sort(
        (a, b) =>
          Number(b.is_carry) - Number(a.is_carry) ||
          b.best_items.length - a.best_items.length ||
          b.frequency - a.frequency
      )
      .slice(0, 3)
      .map((u) => u.unit_id);

    unitProgress = {
      ownedCoreCount: ownedUnitIds.length,
      totalCoreCount: coreRoster.length,
      ownedUnitIds,
      missingKeyUnits,
    };
  }

  return {
    matchScore,
    matchedComponentsCount,
    bestItemHolder,
    userHolderMatch,
    craftableNow,
    almostCraftable,
    unitProgress,
  };
}
