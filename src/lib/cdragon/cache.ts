import type {
  CDragonChampion,
  CDragonItem,
  CDragonSetData,
  CDragonTrait,
} from "@/types/tft";
import { formatCDragonDescription, resolveCDragonAssetUrl } from "./assets";

const CDRAGON_PT_BR_URL =
  "https://raw.communitydragon.org/latest/cdragon/tft/pt_br.json";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas

interface RawCDragonChampion {
  apiName: string;
  name: string;
  cost: number;
  traits: string[];
  tileIcon?: string;
  squareIcon?: string;
  icon?: string;
}

interface RawCDragonTrait {
  apiName: string;
  name: string;
  desc?: string;
  icon?: string;
  effects?: Array<{
    minUnits: number;
    maxUnits: number;
    style: number;
  }>;
}

interface RawCDragonSet {
  name: string;
  number: number;
  mutator?: string;
  champions?: RawCDragonChampion[];
  traits?: RawCDragonTrait[];
}

interface RawCDragonItem {
  apiName: string;
  name: string;
  desc?: string;
  icon?: string;
  composition?: string[];
  effects?: Record<string, number>;
  unique?: boolean;
}

interface RawCDragonRoot {
  setData?: RawCDragonSet[];
  items?: RawCDragonItem[];
}

const globalForCDragon = globalThis as typeof globalThis & {
  __tftCDragonCache?: CDragonSetData;
};

/**
 * Seleciona dinamicamente o Set padrão mais recente:
 * prioriza `mutator` no formato `^TFTSet\d+$` (evitando Revival/PvE/eventos)
 * e escolhe o de maior `number`.
 */
function pickLatestStandardSet(setData: RawCDragonSet[]): RawCDragonSet {
  const validSets = setData.filter(
    (s) => Array.isArray(s.champions) && s.champions.length > 0
  );

  const standardSets = validSets.filter((s) =>
    /^TFTSet\d+$/i.test(s.mutator ?? "")
  );

  const pool = standardSets.length > 0 ? standardSets : validSets;
  if (pool.length === 0) {
    throw new Error("Nenhum Set válido encontrado no JSON do CommunityDragon.");
  }

  return [...pool].sort((a, b) => b.number - a.number)[0];
}

function parseLeanCDragonData(raw: RawCDragonRoot): CDragonSetData {
  if (!raw.setData || raw.setData.length === 0) {
    throw new Error("Payload do CommunityDragon sem setData.");
  }

  const latestSet = pickLatestStandardSet(raw.setData);

  const champions: Record<string, CDragonChampion> = {};
  for (const champ of latestSet.champions ?? []) {
    if (!champ.apiName || !champ.name) continue;
    // Ignora unidades não-jogáveis (ex: dummies/props de custo > 10 ou sem traits)
    if (champ.cost <= 0 || champ.cost > 7) continue;

    champions[champ.apiName] = {
      apiName: champ.apiName,
      name: champ.name,
      cost: champ.cost,
      traits: champ.traits ?? [],
      icon: resolveCDragonAssetUrl(
        champ.tileIcon || champ.squareIcon || champ.icon
      ),
    };
  }

  const traits: Record<string, CDragonTrait> = {};
  for (const trait of latestSet.traits ?? []) {
    if (!trait.apiName || !trait.name) continue;
    traits[trait.apiName] = {
      apiName: trait.apiName,
      name: trait.name,
      desc: formatCDragonDescription(trait.desc),
      icon: resolveCDragonAssetUrl(trait.icon),
      effects: (trait.effects ?? []).map((e) => ({
        minUnits: e.minUnits,
        maxUnits: e.maxUnits,
        style: e.style,
      })),
    };
  }

  const items: Record<string, CDragonItem> = {};
  const components: CDragonItem[] = [];

  for (const item of raw.items ?? []) {
    if (!item.apiName || !item.name || !item.icon) continue;
    // Filtra itens de TFT padrão e componentes básicos
    const isStandardItem =
      item.apiName.startsWith("TFT_Item_") ||
      /^TFT\d+_Item_/.test(item.apiName);
    if (!isStandardItem) continue;

    const comp = item.composition ?? [];
    const isComponent =
      comp.length === 0 &&
      item.apiName.startsWith("TFT_Item_") &&
      [
        "TFT_Item_BFSword",
        "TFT_Item_RecurveBow",
        "TFT_Item_NeedlesslyLargeRod",
        "TFT_Item_TearOfTheGoddess",
        "TFT_Item_ChainVest",
        "TFT_Item_NegatronCloak",
        "TFT_Item_GiantsBelt",
        "TFT_Item_SparringGloves",
        "TFT_Item_Spatula",
        "TFT_Item_FryingPan",
      ].includes(item.apiName);

    const isCraftable = comp.length === 2;

    const parsed: CDragonItem = {
      apiName: item.apiName,
      name: item.name,
      desc: formatCDragonDescription(item.desc, item.effects),
      icon: resolveCDragonAssetUrl(item.icon),
      composition: comp,
      effects: item.effects ?? {},
      unique: Boolean(item.unique),
      isComponent,
      isCraftable,
    };

    items[item.apiName] = parsed;
    if (isComponent) {
      components.push(parsed);
    }
  }

  return {
    setNumber: latestSet.number,
    setName: latestSet.name,
    mutator: latestSet.mutator ?? `TFTSet${latestSet.number}`,
    fetchedAt: Date.now(),
    champions,
    traits,
    items,
    components,
  };
}

/**
 * Obtém os dados enxutos do Set mais recente do CommunityDragon.
 * Usa `cache: 'no-store'` no fetch bruto (pt_br.json > 2MB) e mantém
 * apenas o objeto parseado no cache em memória (`globalThis`) por 6 horas.
 */
export async function getCDragonData(forceRefresh = false): Promise<CDragonSetData> {
  const cached = globalForCDragon.__tftCDragonCache;
  if (
    !forceRefresh &&
    cached &&
    Date.now() - cached.fetchedAt < CACHE_TTL_MS
  ) {
    return cached;
  }

  try {
    const res = await fetch(CDRAGON_PT_BR_URL, {
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`CommunityDragon retornou HTTP ${res.status}`);
    }

    const raw = (await res.json()) as RawCDragonRoot;
    const parsed = parseLeanCDragonData(raw);
    globalForCDragon.__tftCDragonCache = parsed;
    return parsed;
  } catch (err) {
    // Fallback para cache anterior caso a rede falhe momentaneamente
    if (cached) {
      return cached;
    }
    throw err;
  }
}
