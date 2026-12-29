const CDRAGON_GAME_BASE = "https://raw.communitydragon.org/latest/game/";

/**
 * Converte caminhos internos do CommunityDragon (.tex, .dds) para URLs PNG reais.
 * Ex: "ASSETS/UX/TFT/Champions/TFT13_Jinx.tex" ->
 *     "https://raw.communitydragon.org/latest/game/assets/ux/tft/champions/tft13_jinx.png"
 */
export function resolveCDragonAssetUrl(rawPath?: string | null): string {
  if (!rawPath) return "";
  if (rawPath.startsWith("http://") || rawPath.startsWith("https://")) {
    return rawPath;
  }

  const cleaned = rawPath
    .replace(/^\/+/, "")
    .replace(/\.(tex|dds)$/i, ".png")
    .toLowerCase();

  return `${CDRAGON_GAME_BASE}${cleaned}`;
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
  text = text.replace(/<[^>]+>/g, "");

  if (effects) {
    text = text.replace(/@([A-Za-z0-9_]+)(\*100)?@/g, (_, key: string, mult?: string) => {
      const val = effects[key];
      if (typeof val !== "number") return "";
      const num = mult ? Math.round(val * 100) : Math.round(val * 100) / 100;
      return String(num);
    });
  }

  return text
    .replace(/@[A-Za-z0-9_*]+@/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function getCostBorderClass(cost: number): string {
  switch (cost) {
    case 1:
      return "border-zinc-400";
    case 2:
      return "border-emerald-400";
    case 3:
      return "border-sky-400";
    case 4:
      return "border-purple-400";
    case 5:
    default:
      return cost >= 5 ? "border-amber-400" : "border-zinc-500";
  }
}

export function getCostBgClass(cost: number): string {
  switch (cost) {
    case 1:
      return "bg-zinc-700";
    case 2:
      return "bg-emerald-600";
    case 3:
      return "bg-sky-600";
    case 4:
      return "bg-purple-600";
    case 5:
    default:
      return cost >= 5 ? "bg-amber-500" : "bg-zinc-600";
  }
}
