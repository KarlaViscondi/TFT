/**
 * Extrai `major.minor` de `game_version` (ex: "Version 16.2.641.1234" -> "16.2").
 * Retorna "Atual" quando a versão não contém números identificáveis.
 */
export function extractPatch(gameVersion?: string | null): string {
  if (!gameVersion) return "Atual";
  const match = gameVersion.match(/(\d+\.\d+)/);
  return match ? match[1] : "Atual";
}

export function sortPatchesDesc(patches: string[]): string[] {
  return [...patches].sort((a, b) => {
    if (a === "Atual") return -1;
    if (b === "Atual") return 1;
    const [aMaj = 0, aMin = 0] = a.split(".").map(Number);
    const [bMaj = 0, bMin = 0] = b.split(".").map(Number);
    if (bMaj !== aMaj) return bMaj - aMaj;
    return bMin - aMin;
  });
}
