import type {
  AugmentCategory,
  AugmentTier,
  CDragonAugment,
  CDragonChampion,
  CDragonItem,
  CDragonSetData,
  CDragonTrait,
} from "@/types/tft";
import {
  formatAbilityDescription,
  formatCDragonDescription,
  resolveCDragonAssetUrl,
} from "./assets";

const CDRAGON_PT_BR_URL =
  "https://raw.communitydragon.org/latest/cdragon/tft/pt_br.json";

const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas
const CACHE_SCHEMA_VERSION = 11;

// Campeões especiais do Set 19 que são Custo 7 (Prismáticos) in-game,
// mas chegam como cost: 5 no JSON do CommunityDragon
const SPECIAL_COST_OVERRIDES: Record<string, number> = {
  DA_Rakan19: 7,
  DA_Sona19: 7,
  DA_BaronNashor19: 7,
  DA_Smeech19: 7,
};

interface RawCDragonChampion {
  apiName: string;
  name: string;
  cost: number;
  traits: string[];
  tileIcon?: string;
  squareIcon?: string;
  icon?: string;
  stats?: {
    mana?: number;
    initialMana?: number;
    range?: number;
    hp?: number;
    damage?: number;
    attackSpeed?: number;
    armor?: number;
    magicResist?: number;
  };
  ability?: {
    name?: string;
    desc?: string;
    variables?: Array<{ name?: string; value?: number[] }>;
  };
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
  augments?: string[];
}

interface RawCDragonItem {
  apiName: string;
  name: string;
  desc?: string;
  icon?: string;
  composition?: string[];
  effects?: Record<string, number>;
  unique?: boolean;
  associatedTraits?: string[];
  tier?: string | number;
}

interface RawCDragonRoot {
  setData?: RawCDragonSet[];
  items?: RawCDragonItem[];
}

const globalForCDragon = globalThis as typeof globalThis & {
  __tftCDragonCache?: CDragonSetData & { schemaVersion?: number };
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

function detectAugmentTier(
  rawTier: string | number | undefined,
  apiName: string,
  iconPath: string
): AugmentTier {
  // 1. Campo explícito tier (1=silver, 2=gold, 3=prismatic)
  if (rawTier !== undefined && rawTier !== null) {
    const t = String(rawTier).toLowerCase().trim();
    if (t === "prismatic" || t === "3" || t === "tier3") return "prismatic";
    if (t === "gold" || t === "2" || t === "tier2") return "gold";
    if (t === "silver" || t === "1" || t === "tier1") return "silver";
  }

  // 2. Caminho do ícone (lowercase)
  const lowerIcon = iconPath.toLowerCase();
  if (/(tier3|_iii\.|-iii\.|_3\.|prismatic)/.test(lowerIcon)) {
    return "prismatic";
  }
  if (/(tier2|_ii\.|-ii\.|_2\.|gold)/.test(lowerIcon)) {
    return "gold";
  }
  if (/(tier1|_i\.|-i\.|_1\.|silver)/.test(lowerIcon)) {
    return "silver";
  }

  // 3. Sufixo do apiName
  if (/(iii$|_iii\b|3$|_3\b|plus$|crown$|prismatic)/i.test(apiName)) {
    return "prismatic";
  }
  if (/(ii$|_ii\b|2$|_2\b|gold)/i.test(apiName)) {
    return "gold";
  }
  if (/(_i$|_1$|1$|silver)/i.test(apiName)) {
    return "silver";
  }

  return "gold";
}

function classifyAugmentCategory(
  associatedTraits: string[],
  formattedDesc: string
): AugmentCategory {
  if (associatedTraits.length > 0) return "trait";
  const d = formattedDesc.toLowerCase();

  // Verificar Itens antes de Combate para não classificar ex: "Cintos Adicionais" como Tanque
  if (
    /(cinto|espada|arco|l[áa]grima|bast[ãa]o|armadura|capa|luva|componente|item|itens|bigorna|esp[áa]tula|frigideira|artefato|radiante)/.test(
      d
    )
  ) {
    return "items";
  }
  if (/(atualiza[çc][ãa]o|atualizar a loja|trocas|reroll|3 estrelas|3★)/.test(d)) {
    return "reroll";
  }
  if (/(ouro|xp|experi[êe]ncia|n[íi]vel|juros|loja)/.test(d)) {
    return "econ";
  }
  if (/(poder de habilidade|mana|conjura)/.test(d)) {
    return "combat_ap";
  }
  if (/(dano de ataque|velocidade de ataque|acerto cr[íi]tico)/.test(d)) {
    return "combat_ad";
  }
  if (/(vida|escudo|vampirismo|curar|cura|resist[êe]ncia m[áa]gica)/.test(d)) {
    return "combat_tank";
  }
  return "combat_general";
}

function parseLeanCDragonData(raw: RawCDragonRoot): CDragonSetData {
  if (!raw.setData || raw.setData.length === 0) {
    throw new Error("Payload do CommunityDragon sem setData.");
  }

  const latestSet = pickLatestStandardSet(raw.setData);

  const champions: Record<string, CDragonChampion> = {};
  for (const champ of latestSet.champions ?? []) {
    if (!champ.apiName || !champ.name) continue;
    // Ignora unidades não-jogáveis (sem traits ou custo inválido), preservando custos 6, 7, 8+
    if (champ.cost <= 0 || champ.cost > 10) continue;
    if (!champ.traits || champ.traits.length === 0) continue;

    const rawDesc = champ.ability?.desc ?? "";
    const effectiveCost = SPECIAL_COST_OVERRIDES[champ.apiName] ?? champ.cost;
    champions[champ.apiName] = {
      apiName: champ.apiName,
      name: champ.name,
      cost: effectiveCost,
      traits: champ.traits ?? [],
      icon: resolveCDragonAssetUrl(
        champ.tileIcon || champ.squareIcon || champ.icon
      ),
      stats: {
        mana: champ.stats?.mana,
        initialMana: champ.stats?.initialMana,
        range: champ.stats?.range,
        hp: champ.stats?.hp,
        damage: champ.stats?.damage,
        attackSpeed: champ.stats?.attackSpeed,
        armor: champ.stats?.armor,
        magicResist: champ.stats?.magicResist,
      },
      ability: {
        name: champ.ability?.name ?? "",
        desc: rawDesc,
        formattedDesc: formatAbilityDescription(
          rawDesc,
          champ.ability?.variables
        ),
      },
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
  const componentMap = new Map<string, CDragonItem>();

  const BASIC_COMPONENT_IDS = new Set([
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
  ]);

  // Indexa TODOS os itens do pt_br.json (Emblemas, Artefatos, Radiantes, Suporte, exclusivos de Set)
  for (const item of raw.items ?? []) {
    if (!item.apiName || !item.name) continue;

    const comp = item.composition ?? [];
    const isComponent = comp.length === 0 && BASIC_COMPONENT_IDS.has(item.apiName);
    const isCraftable = comp.length === 2;
    const resolvedIcon = resolveCDragonAssetUrl(item.icon);

    const existing = items[item.apiName];
    // Nunca sobrescrever um item que já tenha ícone válido por outro com ícone vazio
    if (existing && existing.icon && !resolvedIcon) {
      continue;
    }

    const parsed: CDragonItem = {
      apiName: item.apiName,
      name: item.name,
      desc: formatCDragonDescription(item.desc, item.effects),
      icon: resolvedIcon || existing?.icon || "",
      composition: comp,
      effects: item.effects ?? {},
      unique: Boolean(item.unique),
      isComponent,
      isCraftable,
      associatedTraits: item.associatedTraits ?? [],
    };

    items[item.apiName] = parsed;
    if (isComponent && parsed.icon) {
      componentMap.set(parsed.apiName, parsed);
    }
  }

  // Indexa Augments do Set atual (latestSet.augments)
  const setAugmentNames = new Set(latestSet.augments ?? []);
  const augments: Record<string, CDragonAugment> = {};

  for (const item of raw.items ?? []) {
    if (!item.apiName || !item.name || !item.desc) continue;
    const isSetAugment =
      setAugmentNames.size > 0
        ? setAugmentNames.has(item.apiName)
        : /augment/i.test(item.apiName);
    if (!isSetAugment) continue;

    const resolvedIcon = resolveCDragonAssetUrl(item.icon);
    if (!resolvedIcon) continue;
    if (augments[item.apiName]) continue;

    const formattedDesc = formatCDragonDescription(item.desc, item.effects);
    const associatedTraits = item.associatedTraits ?? [];

    augments[item.apiName] = {
      apiName: item.apiName,
      name: item.name,
      icon: resolvedIcon,
      associatedTraits,
      formattedDesc,
      tier: detectAugmentTier(item.tier, item.apiName, item.icon ?? ""),
      category: classifyAugmentCategory(associatedTraits, formattedDesc),
    };
  }

  return {
    setNumber: latestSet.number,
    setName: latestSet.name,
    mutator: latestSet.mutator ?? `TFTSet${latestSet.number}`,
    fetchedAt: Date.now(),
    champions,
    traits,
    items,
    components: [...componentMap.values()],
    augments,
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
    cached.schemaVersion === CACHE_SCHEMA_VERSION &&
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
    globalForCDragon.__tftCDragonCache = {
      ...parsed,
      schemaVersion: CACHE_SCHEMA_VERSION,
    };
    return parsed;
  } catch (err) {
    // Fallback para cache anterior caso a rede falhe momentaneamente
    if (cached) {
      return cached;
    }
    throw err;
  }
}
