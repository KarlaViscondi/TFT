const CDRAGON_GAME_BASE = "https://raw.communitydragon.org/latest/game/";

/**
 * Normaliza caminhos do CommunityDragon para URLs PNG reais.
 */
export function cdragonAssetUrl(rawPath?: string | null): string | null {
  if (!rawPath || !rawPath.trim()) return null;
  const trimmed = rawPath.trim();
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }

  const normalizedPath = trimmed
    .replace(/^\/+/, "")
    .toLowerCase()
    .replace(/^assets\/assets\//, "assets/")
    .replace(/\.(tex|dds)$/i, ".png");

  return `${CDRAGON_GAME_BASE}${normalizedPath}`;
}

export function resolveCDragonAssetUrl(rawPath?: string | null): string {
  return cdragonAssetUrl(rawPath) ?? "";
}

/**
 * Limpa tags HTML/variáveis simples de descrições do CommunityDragon para exibição legível.
 */
export function formatCDragonDescription(
  desc: string | undefined,
  effects?: Record<string, number>
): string {
  if (!desc) return "";

  let text = desc.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/%i:[^%]+%/g, "");
  text = text.replace(/<[^>]+>/g, "");

  if (effects) {
    text = text.replace(
      /@([A-Za-z0-9_]+)(\*100)?@/g,
      (_, key: string, mult?: string) => {
        const val = effects[key];
        if (typeof val !== "number") return "";
        const num = mult ? Math.round(val * 100) : Math.round(val * 100) / 100;
        return String(num);
      }
    );
  }

  return text
    .replace(/@[A-Za-z0-9_*]+@/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function formatAbilityDescription(
  desc: string | undefined,
  variables?: Array<{ name?: string; value?: number[] }>
): string {
  if (!desc) return "";

  const varMap = new Map<string, number[]>();
  for (const v of variables ?? []) {
    if (v.name && Array.isArray(v.value)) {
      varMap.set(v.name.toLowerCase(), v.value);
    }
  }

  let text = desc.replace(/<br\s*\/?>/gi, "\n");
  text = text.replace(/%i:[^%]+%/g, "");
  text = text.replace(/<[^>]+>/g, "");

  text = text.replace(
    /@([A-Za-z0-9_]+)(\*100)?@/g,
    (_, rawKey: string, mult?: string) => {
      const lowerKey = rawKey.toLowerCase();
      const vals =
        varMap.get(lowerKey) ??
        (lowerKey.startsWith("modified")
          ? varMap.get(lowerKey.slice("modified".length))
          : undefined);

      if (!vals || vals.length === 0) return "";
      const scale = mult ? 100 : 1;
      const tiers = vals.slice(1, 4).map((n) => Math.round(n * scale * 10) / 10);
      if (tiers.length === 0) {
        const single = Math.round((vals[0] ?? 0) * scale * 10) / 10;
        return String(single);
      }
      const allEqual = tiers.every((t) => t === tiers[0]);
      return allEqual ? String(tiers[0]) : tiers.join("/");
    }
  );

  return text
    .replace(/@[A-Za-z0-9_*]+@/g, "")
    .replace(/\(\s*\)/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const LEGACY_ITEM_ALIASES: Record<string, string> = {
  madredsbloodrazor: "giantslayer",
  guardianangel: "edgeofnight",
  unstableconcoction: "handofjustice",
  leviathan: "nashorstooth",
  frozenheart: "protectorsvow",
  rapidfirecannon: "redbuff",
  forceofnature: "tacticianscrown",
  powergauntlet: "guardbreaker",
};

export function normalizeComponentId(id: string): string {
  return id
    .replace(
      /^(?:TFT_Item_Artifact_|TFT_Item_Radiant_|TFT_Item_|DA_Component_|TFT\d*_Item_|DA_)/i,
      ""
    )
    .toLowerCase()
    .trim();
}

function stripItemPrefixes(id: string): string {
  return normalizeComponentId(id);
}

/**
 * Resolve um item na seguinte ordem:
 * 1. Match exato
 * 2. Match case-insensitive por apiName
 * 3. Match normalizado removendo prefixos (DA_, TFT_Item_, TFT_Item_Artifact_, etc.)
 * 4. Mapa de aliases legados da Riot API
 */
export function resolveItem<T>(
  itemId: string,
  itemsByApiName?: Record<string, T>
): T | undefined {
  if (!itemsByApiName || !itemId) return undefined;

  // 1. Match exato
  if (itemsByApiName[itemId]) return itemsByApiName[itemId];

  const lowerId = itemId.toLowerCase();

  // 2. Match case-insensitive por apiName
  for (const [key, value] of Object.entries(itemsByApiName)) {
    if (key.toLowerCase() === lowerId) {
      return value;
    }
  }

  // 3. Match removendo prefixos
  const baseKey = stripItemPrefixes(itemId);
  if (baseKey) {
    for (const [key, value] of Object.entries(itemsByApiName)) {
      if (stripItemPrefixes(key) === baseKey) {
        return value;
      }
    }
  }

  // 4. Aliases legados
  const aliasTarget = LEGACY_ITEM_ALIASES[baseKey];
  if (aliasTarget) {
    for (const [key, value] of Object.entries(itemsByApiName)) {
      if (stripItemPrefixes(key) === aliasTarget) {
        return value;
      }
    }
  }

  return undefined;
}

export function getCostFrameClass(cost: number): string {
  // Avalia primeiro custos especiais (>= 6) para nunca cair no dourado de custo 5
  if (cost >= 6) return "cost-border-prismatic";
  if (cost === 5) return "cost-border-5";
  if (cost === 4) return "cost-border-4";
  if (cost === 3) return "cost-border-3";
  if (cost === 2) return "cost-border-2";
  return "cost-border-1";
}

export function getCostSpinClass(cost: number, isHero = false): string {
  if (cost >= 6) return "cost-spin-prismatic";
  if (cost === 5) return "cost-spin-5";
  if (cost === 4) return "cost-spin-4";
  if (cost === 3) return "cost-spin-3";
  if (cost === 2) return isHero ? "cost-spin-2" : "cost-border-2";
  return isHero ? "cost-spin-1" : "cost-border-1";
}

export function getCostGlowClass(cost: number): string {
  if (cost >= 6) return "cost-glow-prismatic";
  if (cost === 5) return "cost-glow-5";
  if (cost === 4) return "cost-glow-4";
  if (cost === 3) return "cost-glow-3";
  if (cost === 2) return "cost-glow-2";
  return "cost-glow-1";
}

export function getCostBorderClass(cost: number): string {
  if (cost >= 6) return "border-cyan-400";
  if (cost === 5) return "border-amber-400";
  if (cost === 4) return "border-purple-400";
  if (cost === 3) return "border-blue-500";
  if (cost === 2) return "border-green-500";
  return "border-gray-500";
}

export function getAvpTextClass(avp: number): string {
  if (avp <= 4.15) return "text-emerald-400";
  if (avp <= 4.55) return "text-[#F4F4F8]";
  return "text-rose-400";
}

/**
 * Normaliza texto removendo acentos, apóstrofos/símbolos e convertendo para minúsculas.
 */
export function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toLowerCase();
}
