import type { CDragonSetData, CompStatsRow } from "@/types/tft";
import type { PivotMatchResult } from "@/lib/tft/pivotMatcher";

export type LevelCurveType =
  | "1-Cost Reroll"
  | "2-Cost Reroll"
  | "3-Cost Reroll"
  | "Fast 8"
  | "Fast 9";

export interface GameplanPhase {
  stageLabel: string;
  title: string;
  tip: string;
  unitIds: string[];
  highlightItemId?: string | null;
}

export interface CompGameplan {
  curve: LevelCurveType;
  early: GameplanPhase;
  mid: GameplanPhase;
  late: GameplanPhase;
}

function detectCurve(
  comp: CompStatsRow,
  cdragon: CDragonSetData
): LevelCurveType {
  const roster = comp.core_units.filter((u) => !u.is_flex);
  const carry =
    roster.find((u) => u.is_carry) ??
    [...roster].sort((a, b) => b.best_items.length - a.best_items.length)[0];
  const carryCost = carry ? cdragon.champions[carry.unit_id]?.cost ?? 4 : 4;
  const isRerollCarry = carry && (carry.avg_tier ?? 1) >= 2.35;

  if (isRerollCarry || carryCost <= 3) {
    if (carryCost <= 1) return "1-Cost Reroll";
    if (carryCost === 2) return "2-Cost Reroll";
    if (carryCost === 3 && (carry?.avg_tier ?? 1) >= 2.2) {
      return "3-Cost Reroll";
    }
  }

  const highCostCount = roster.filter(
    (u) => (cdragon.champions[u.unit_id]?.cost ?? 1) >= 5
  ).length;
  if (carryCost >= 5 || highCostCount >= 3) {
    return "Fast 9";
  }

  return "Fast 8";
}

export function buildCompGameplan(
  comp: CompStatsRow,
  cdragon: CDragonSetData,
  pivot: PivotMatchResult | null,
  earlyUnitIds: string[],
  flexUnitIds: string[]
): CompGameplan {
  const curve = detectCurve(comp, cdragon);
  const roster = comp.core_units.filter((u) => !u.is_flex);
  const carries = roster.filter((u) => u.is_carry || u.best_items.length > 0);
  const mainCarry = carries[0] ?? roster[0];
  const firstItemId = mainCarry?.best_items[0] ?? null;
  const holderId = pivot?.bestItemHolder?.championId ?? earlyUnitIds[0] ?? null;

  const mainTraitId = comp.core_traits[0]?.trait_id;
  const mainTraitName = mainTraitId
    ? cdragon.traits[mainTraitId]?.name ?? mainTraitId
    : "sinergia principal";

  const midUnits = roster
    .filter((u) => {
      const cost = cdragon.champions[u.unit_id]?.cost ?? 1;
      return cost >= 2 && cost <= 4;
    })
    .slice(0, 4)
    .map((u) => u.unit_id);

  const lateUnits = [
    ...carries.slice(0, 2).map((u) => u.unit_id),
    ...flexUnitIds.slice(0, 2),
  ].filter((id, idx, arr) => arr.indexOf(id) === idx);

  const earlyList = [
    ...(holderId ? [holderId] : []),
    ...earlyUnitIds.filter((id) => id !== holderId),
  ].slice(0, 4);

  if (curve === "1-Cost Reroll") {
    return {
      curve,
      early: {
        stageLabel: "Estágio 2 • Início",
        title: "Nv. 4–5 sem comprar XP",
        tip: "Faça sequência de derrotas ou economize no Estágio 2 acumulando cópias do carry.",
        unitIds: earlyList,
        highlightItemId: firstItemId,
      },
      mid: {
        stageLabel: "Estágio 3 • Meio",
        title: "Roll no 3-1 (Nv. 4/5) para 3★",
        tip: `Roleta até estabilizar 3★ e suba ao Nv. 6–7 mantendo ${mainTraitName}.`,
        unitIds: midUnits,
      },
      late: {
        stageLabel: "Estágio 4+ • Final",
        title: "Fechar sinergias no Nv. 8",
        tip: "Complete as traits de suporte e encaixe peças flex de custo alto.",
        unitIds: lateUnits,
      },
    };
  }

  if (curve === "2-Cost Reroll") {
    return {
      curve,
      early: {
        stageLabel: "Estágio 2 • Início",
        title: "Nv. 4 no 2-1 • Nv. 5 no 2-5",
        tip: "Jogue pelo tabuleiro mais forte ou economia limpa guardando cópias 2★.",
        unitIds: earlyList,
        highlightItemId: firstItemId,
      },
      mid: {
        stageLabel: "Estágio 3 • Meio",
        title: "Slow Roll no Nv. 6 (>50 ouro)",
        tip: `Mantenha 50 de ouro no Nv. 6 rolando pelo carry 3★ e ${mainTraitName}.`,
        unitIds: midUnits,
      },
      late: {
        stageLabel: "Estágio 4+ • Final",
        title: "Subir Nv. 7–8 após 3★",
        tip: "Feche as sinergias finais e adicione unidades flex para o cap.",
        unitIds: lateUnits,
      },
    };
  }

  if (curve === "3-Cost Reroll") {
    return {
      curve,
      early: {
        stageLabel: "Estágio 2 • Início",
        title: "Economia até 50 de ouro",
        tip: "Use o Item Holder inicial para preservar vida sem gastar ouro à toa.",
        unitIds: earlyList,
        highlightItemId: firstItemId,
      },
      mid: {
        stageLabel: "Estágio 3–4 • Meio",
        title: "Slow Roll no Nv. 7",
        tip: `Suba ao Nv. 7 no 3-5/4-1 e role acima de 50 ouro para 3★ em ${mainTraitName}.`,
        unitIds: midUnits,
      },
      late: {
        stageLabel: "Estágio 4+ • Final",
        title: "Nv. 8–9 para fechar cap",
        tip: "Suba após fechar 3★ e encaixe lendárias ou peças flex.",
        unitIds: lateUnits,
      },
    };
  }

  if (curve === "Fast 9") {
    return {
      curve,
      early: {
        stageLabel: "Estágio 2 • Início",
        title: "Win Streak + Item Holder",
        tip: "Feche itens cedo no holder para salvar HP e acelerar economia.",
        unitIds: earlyList,
        highlightItemId: firstItemId,
      },
      mid: {
        stageLabel: "Estágio 3–4 • Meio",
        title: "Estabilizar Nv. 8 sem zerar",
        tip: `Use ${mainTraitName} e carries intermediários para atravessar o Estágio 4.`,
        unitIds: midUnits,
      },
      late: {
        stageLabel: "Estágio 5+ • Final",
        title: "Nv. 9 no 5-1/5-2 pelos Lendários",
        tip: "Troque o holder pelos carries custo 5–7 e complete com unidades flex.",
        unitIds: lateUnits,
      },
    };
  }

  // Fast 8 / Vertical (carries custo 4)
  return {
    curve,
    early: {
      stageLabel: "Estágio 2 • Início",
      title: "Nv. 4 no 2-1 • Nv. 5 no 2-5",
      tip: "Monte linha de frente sólida com o Item Holder carregando o 1º item.",
      unitIds: earlyList,
      highlightItemId: firstItemId,
    },
    mid: {
      stageLabel: "Estágio 3 • Meio",
      title: "Nv. 6 no 3-2 • Nv. 7 no 3-5/4-1",
      tip: `Mantenha ${mainTraitName} ativa e preserve ouro para a transição do Estágio 4.`,
      unitIds: midUnits,
    },
    late: {
      stageLabel: "Estágio 4+ • Final",
      title: "Roll no 4-2 (Nv. 8) + Nv. 9",
      tip: "Role no 4-2 para fechar carries 2★ e suba ao Nv. 9 para encaixar flex.",
      unitIds: lateUnits,
    },
  };
}
