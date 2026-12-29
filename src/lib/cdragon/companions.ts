const COMPANIONS_URL =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/pt_br/v1/companions.json";
const COMPANION_ASSET_BASE =
  "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/";

const TTL_MS = 6 * 60 * 60 * 1000;

export interface CDragonCompanionInfo {
  contentId: string;
  itemId: number;
  name: string;
  speciesName: string;
  rarity: string;
  level: number;
  icon: string;
}

interface RawCompanion {
  contentId?: string;
  itemId?: number;
  name?: string;
  speciesName?: string;
  rarity?: string;
  level?: number;
  loadoutsIcon?: string;
}

const globalForCompanions = globalThis as typeof globalThis & {
  __tftCompanionsCache?: {
    fetchedAt: number;
    byContentId: Record<string, CDragonCompanionInfo>;
    byItemId: Record<number, CDragonCompanionInfo>;
  };
};

function resolveCompanionIcon(rawPath?: string): string {
  if (!rawPath) return "";
  const cleaned = rawPath.replace(/^\/lol-game-data\//i, "").replace(/^\/+/, "");
  return `${COMPANION_ASSET_BASE}${cleaned.toLowerCase()}`;
}

export async function getCompanionsData(): Promise<{
  byContentId: Record<string, CDragonCompanionInfo>;
  byItemId: Record<number, CDragonCompanionInfo>;
}> {
  const cached = globalForCompanions.__tftCompanionsCache;
  if (cached && Date.now() - cached.fetchedAt < TTL_MS) {
    return { byContentId: cached.byContentId, byItemId: cached.byItemId };
  }

  const res = await fetch(COMPANIONS_URL, { cache: "no-store" });
  if (!res.ok) {
    if (cached) {
      return { byContentId: cached.byContentId, byItemId: cached.byItemId };
    }
    throw new Error(`Erro ao carregar companions.json (${res.status})`);
  }

  const rawList = (await res.json()) as RawCompanion[];
  const byContentId: Record<string, CDragonCompanionInfo> = {};
  const byItemId: Record<number, CDragonCompanionInfo> = {};

  for (const c of rawList) {
    if (!c.contentId || !c.name) continue;
    const info: CDragonCompanionInfo = {
      contentId: c.contentId.toLowerCase(),
      itemId: c.itemId ?? 0,
      name: c.name,
      speciesName: c.speciesName ?? "",
      rarity: c.rarity ?? "Default",
      level: c.level ?? 1,
      icon: resolveCompanionIcon(c.loadoutsIcon),
    };
    byContentId[info.contentId] = info;
    if (info.itemId > 0) {
      byItemId[info.itemId] = info;
    }
  }

  globalForCompanions.__tftCompanionsCache = {
    fetchedAt: Date.now(),
    byContentId,
    byItemId,
  };

  return { byContentId, byItemId };
}
