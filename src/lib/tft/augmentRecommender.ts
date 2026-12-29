import { resolveItem } from "@/lib/cdragon/assets";
import type {
  AugmentTier,
  CDragonAugment,
  CDragonSetData,
  CompStatsRow,
} from "@/types/tft";

export type CompPlaystyle = "Reroll" | "Fast 8/9" | "Vertical" | "Flex";

export interface AugmentRecommendationResult {
  playstyle: CompPlaystyle;
  priorities: string[];
  recommendedAugments: CDragonAugment[];
}

const AP_ITEM_HINTS = [
  "jeweledgauntlet",
  "rabadonsdeathcap",
  "bluebuff",
  "spearofshojin",
  "archangelsstaff",
  "voidstaff",
  "morellonomicon",
  "nashorstooth",
  "adaptivehelm",
  "ionic",
];

const AD_ITEM_HINTS = [
  "infinityedge",
  "guinsoosrageblade",
  "giantslayer",
  "lastwhisper",
  "deathblade",
  "runaanshurricane",
  "kraken",
  "bloodthirster",
  "titansresolve",
  "edgeofnight",
  "redbuff",
];

const TANK_ITEM_HINTS = [
  "warmogs",
  "gargoyle",
  "bramble",
  "dragonsclaw",
  "sunfire",
  "protectorsvow",
  "steadfast",
  "evenshroud",
  "crownguard",
];

function detectPlaystyle(
  comp: CompStatsRow,
  cdragon: CDragonSetData
): CompPlaystyle {
  const units = comp.core_units ?? [];
  const hasThreeStarCarry = units.some((u) => u.avg_tier >= 2.45);
  const lowCostRerollCount = units.filter((u) => {
    const cost = cdragon.champions[u.unit_id]?.cost ?? 1;
    return cost <= 2 && u.avg_tier >= 2.0;
  }).length;

  if (hasThreeStarCarry || lowCostRerollCount >= 2) {
    return "Reroll";
  }

  const topTrait = comp.core_traits?.[0];
  if (topTrait && (topTrait.num_units >= 5 || topTrait.style >= 3)) {
    return "Vertical";
  }

  const highCostCount = units.filter((u) => {
    const cost = cdragon.champions[u.unit_id]?.cost ?? 1;
    return cost >= 4;
  }).length;
  const legendaryCount = units.filter((u) => {
    const cost = cdragon.champions[u.unit_id]?.cost ?? 1;
    return cost >= 5;
  }).length;

  if (highCostCount >= 3 || legendaryCount >= 2) {
    return "Fast 8/9";
  }

  return "Flex";
}

function getPrioritiesForPlaystyle(playstyle: CompPlaystyle): string[] {
  switch (playstyle) {
    case "Fast 8/9":
      return ["Econ", "Combate", "Itens"];
    case "Reroll":
      return ["Reroll", "Combate", "Itens"];
    case "Vertical":
      return ["Trait", "Itens", "Combate"];
    case "Flex":
    default:
      return ["Itens", "Combate", "Econ"];
  }
}

function detectCarryDamageProfile(
  comp: CompStatsRow,
  cdragon: CDragonSetData
): "ap" | "ad" | "tank" | "mixed" {
  const carry =
    comp.core_units.find((u) => u.is_carry) ?? comp.core_units[0];
  if (!carry) return "mixed";

  let apScore = 0;
  let adScore = 0;
  let tankScore = 0;

  for (const itemId of carry.best_items ?? []) {
    const item = resolveItem(itemId, cdragon.items);
    const key = `${itemId} ${item?.apiName ?? ""}`.toLowerCase();
    if (AP_ITEM_HINTS.some((h) => key.includes(h))) apScore += 1;
    if (AD_ITEM_HINTS.some((h) => key.includes(h))) adScore += 1;
    if (TANK_ITEM_HINTS.some((h) => key.includes(h))) tankScore += 1;
  }

  if (apScore > adScore && apScore >= tankScore) return "ap";
  if (adScore > apScore && adScore >= tankScore) return "ad";
  if (tankScore > apScore && tankScore > adScore) return "tank";
  return "mixed";
}

export function recommendAugmentsForComp(
  comp: CompStatsRow,
  cdragon: CDragonSetData
): AugmentRecommendationResult {
  const playstyle = detectPlaystyle(comp, cdragon);
  const priorities = getPrioritiesForPlaystyle(playstyle);
  const damageProfile = detectCarryDamageProfile(comp, cdragon);

  const allAugments = Object.values(cdragon.augments ?? {});
  if (allAugments.length === 0) {
    return { playstyle, priorities, recommendedAugments: [] };
  }

  // Conjunto de traits da comp (apiName e nome em lowercase)
  const compTraitKeys = new Set<string>();
  for (const tr of comp.core_traits.slice(0, 3)) {
    compTraitKeys.add(tr.trait_id.toLowerCase());
    const trName = cdragon.traits[tr.trait_id]?.name;
    if (trName) compTraitKeys.add(trName.toLowerCase());
  }

  const scored = allAugments.map((aug) => {
    let score = 0;

    // 1. Sinergia direta com traits da comp
    const matchesTrait = aug.associatedTraits.some((at) =>
      compTraitKeys.has(at.toLowerCase())
    );
    if (matchesTrait) {
      score += 55;
    } else if (aug.category === "trait") {
      // Augment de outra trait não relacionada
      score -= 20;
    }

    // 2. Compatibilidade com playstyle
    if (playstyle === "Reroll") {
      if (aug.category === "reroll") score += 28;
      if (aug.category === "econ") score += 12;
    } else if (playstyle === "Fast 8/9") {
      if (aug.category === "econ") score += 28;
      if (aug.category === "items") score += 14;
    } else if (playstyle === "Vertical") {
      if (aug.category === "items") score += 18;
      if (aug.category === "combat_general") score += 12;
    } else {
      if (aug.category === "items") score += 22;
      if (aug.category === "econ") score += 14;
    }

    // 3. Compatibilidade com perfil de dano do carry
    if (damageProfile === "ap" && aug.category === "combat_ap") score += 24;
    if (damageProfile === "ad" && aug.category === "combat_ad") score += 24;
    if (damageProfile === "tank" && aug.category === "combat_tank") score += 22;
    if (aug.category === "combat_general") score += 14;
    if (aug.category === "combat_tank" && damageProfile !== "tank") score += 8;

    return { aug, score };
  });

  scored.sort((a, b) => b.score - a.score);

  // Seleciona mix equilibrado de 8 augments sem repetir apiName, ícone ou nome base
  const tierQuotas: Array<{ tier: AugmentTier; limit: number }> = [
    { tier: "silver", limit: 2 },
    { tier: "gold", limit: 3 },
    { tier: "prismatic", limit: 3 },
  ];
  const selected: CDragonAugment[] = [];
  const usedApiNames = new Set<string>();
  const usedIcons = new Set<string>();
  const usedBaseNames = new Set<string>();

  const getBaseName = (name: string) =>
    name
      .replace(/\s+(I{1,3}|[1-3]|\+)$/i, "")
      .trim()
      .toLowerCase();

  const canPick = (aug: CDragonAugment) => {
    const base = getBaseName(aug.name);
    return (
      !usedApiNames.has(aug.apiName) &&
      !usedIcons.has(aug.icon) &&
      !usedBaseNames.has(base)
    );
  };

  const markPicked = (aug: CDragonAugment) => {
    selected.push(aug);
    usedApiNames.add(aug.apiName);
    usedIcons.add(aug.icon);
    usedBaseNames.add(getBaseName(aug.name));
  };

  for (const { tier, limit } of tierQuotas) {
    let count = 0;
    for (const item of scored) {
      if (count >= limit) break;
      if (item.aug.tier !== tier) continue;
      if (!canPick(item.aug)) continue;
      markPicked(item.aug);
      count += 1;
    }
  }

  // Se algum tier não tinha suficientes, completa até 8 com os melhores restantes
  if (selected.length < 8) {
    for (const item of scored) {
      if (selected.length >= 8) break;
      if (!canPick(item.aug)) continue;
      markPicked(item.aug);
    }
  }

  return {
    playstyle,
    priorities,
    recommendedAugments: selected.slice(0, 8),
  };
}
