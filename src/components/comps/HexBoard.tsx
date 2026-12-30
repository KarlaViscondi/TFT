"use client";

import React, { useState } from "react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getCostFrameClass } from "@/lib/cdragon/assets";
import type { CDragonSetData, CompCoreUnit } from "@/types/tft";
import { ChampionTooltip } from "@/components/ui/ChampionTooltip";

interface HexBoardProps {
  units: CompCoreUnit[];
  resetSignal?: number;
  initialBoardParam?: string | null;
  onBoardChange?: (serialized: string | null) => void;
}

interface BoardPlacement {
  row: number;
  col: number;
  unit: CompCoreUnit;
}

const ROWS = 4;
const COLS = 7;

function serializePlacements(placements: BoardPlacement[]): string {
  return placements
    .map((p) => `${p.unit.unit_id}:${p.row}-${p.col}`)
    .join(",");
}

function buildInitialPlacements(
  units: CompCoreUnit[],
  cdragon: CDragonSetData | null,
  initialBoardParam?: string | null
): BoardPlacement[] {
  const occupied = new Set<string>();
  const result: BoardPlacement[] = [];

  const parsedPositions = new Map<string, { row: number; col: number }>();
  if (initialBoardParam) {
    for (const token of initialBoardParam.split(",")) {
      const [unitId, pos] = token.split(":");
      if (!unitId || !pos) continue;
      const [rStr, cStr] = pos.split("-");
      const r = Number(rStr);
      const c = Number(cStr);
      if (
        Number.isInteger(r) &&
        Number.isInteger(c) &&
        r >= 0 &&
        r < ROWS &&
        c >= 0 &&
        c < COLS
      ) {
        parsedPositions.set(unitId, { row: r, col: c });
      }
    }
  }

  const frontCols = [1, 3, 5, 2, 4, 0, 6];
  const backCols = [0, 6, 1, 5, 2, 4, 3];
  let frontIdx = 0;
  let backIdx = 0;

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    const champ = cdragon?.champions[u.unit_id];
    const range = champ?.stats?.range;
    const cost = champ?.cost ?? 1;

    // Usa stats.range do CommunityDragon: range <= 2 vai para frontline (row 0/1), range >= 3 para backline (row 3/2)
    const override = parsedPositions.get(u.unit_id);
    let row: number;
    let col: number;

    if (override && !occupied.has(`${override.row}-${override.col}`)) {
      row = override.row;
      col = override.col;
    } else if (typeof range === "number") {
      if (range <= 2) {
        col = frontCols[frontIdx % frontCols.length];
        row = frontIdx >= frontCols.length ? 1 : 0;
        frontIdx++;
      } else {
        col = backCols[backIdx % backCols.length];
        row = backIdx >= backCols.length ? 2 : 3;
        backIdx++;
      }
    } else if (!u.is_carry && cost <= 3) {
      col = frontCols[frontIdx % frontCols.length];
      row = frontIdx >= frontCols.length ? 1 : 0;
      frontIdx++;
    } else {
      col = backCols[backIdx % backCols.length];
      row = backIdx >= backCols.length ? 2 : 3;
      backIdx++;
    }

    while (occupied.has(`${row}-${col}`)) {
      col = (col + 1) % COLS;
      if (col === 0) {
        row = (row + 1) % ROWS;
      }
    }

    occupied.add(`${row}-${col}`);
    result.push({ row, col, unit: u });
  }

  return result;
}

export function HexBoard({
  units,
  resetSignal = 0,
  initialBoardParam = null,
  onBoardChange,
}: HexBoardProps) {
  const { data } = useCDragon();
  const [placements, setPlacements] = useState<BoardPlacement[]>(() =>
    buildInitialPlacements(units, data, initialBoardParam)
  );
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [draggedUnitId, setDraggedUnitId] = useState<string | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [showNames, setShowNames] = useState(false);

  const placementKey = `${units.map((u) => u.unit_id).join(",")}|${
    data ? data.setNumber : 0
  }|${resetSignal}`;
  const [prevKey, setPrevKey] = useState(placementKey);
  const [prevReset, setPrevReset] = useState(resetSignal);

  if (placementKey !== prevKey) {
    const wasReset = resetSignal !== prevReset;
    setPrevKey(placementKey);
    setPrevReset(resetSignal);
    setPlacements(
      buildInitialPlacements(units, data, wasReset ? null : initialBoardParam)
    );
    setSelectedUnitId(null);
  }

  const hoveredTraits = hoveredUnitId
    ? data?.champions[hoveredUnitId]?.traits ?? []
    : [];

  const moveOrSwapUnit = (unitId: string, targetRow: number, targetCol: number) => {
    const draggedIdx = placements.findIndex((p) => p.unit.unit_id === unitId);
    if (draggedIdx === -1) return;

    const targetIdx = placements.findIndex(
      (p) => p.row === targetRow && p.col === targetCol
    );

    const next = [...placements];
    const draggedPos = { ...next[draggedIdx] };

    if (targetIdx !== -1) {
      next[draggedIdx] = {
        ...next[draggedIdx],
        row: targetRow,
        col: targetCol,
      };
      next[targetIdx] = {
        ...next[targetIdx],
        row: draggedPos.row,
        col: draggedPos.col,
      };
    } else {
      next[draggedIdx] = {
        ...next[draggedIdx],
        row: targetRow,
        col: targetCol,
      };
    }

    setPlacements(next);
    onBoardChange?.(serializePlacements(next));
  };

  const handleDropOnHex = (targetRow: number, targetCol: number) => {
    if (!draggedUnitId) return;
    moveOrSwapUnit(draggedUnitId, targetRow, targetCol);
    setDraggedUnitId(null);
  };

  const handleHexClick = (
    targetRow: number,
    targetCol: number,
    occupantUnitId?: string
  ) => {
    if (selectedUnitId) {
      if (selectedUnitId !== occupantUnitId) {
        moveOrSwapUnit(selectedUnitId, targetRow, targetCol);
      }
      setSelectedUnitId(null);
    } else if (occupantUnitId) {
      setSelectedUnitId(occupantUnitId);
    }
  };

  return (
    <div className="flex h-full min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-white/[0.08] bg-[#0A0A10] p-3 sm:p-4">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
            Posicionamento (4×7)
          </h4>
          {hoveredUnitId ? (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-[11px] font-semibold text-[#C4B5FD]">
                {data?.champions[hoveredUnitId]?.name ?? hoveredUnitId}:
              </span>
              {hoveredTraits.map((trName) => (
                <span
                  key={trName}
                  className="rounded border border-[#8B5CF6]/40 bg-[#8B5CF6]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#C4B5FD]"
                >
                  {trName}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-[11px] text-[#6B7280]">
              Arraste as peças para testar variações
            </span>
          )}
        </div>

        {/* Grade Hexagonal 4x7 */}
        <div className="max-w-full overflow-x-auto py-1">
          <div className="mx-auto flex w-fit flex-col gap-1 sm:gap-1.5">
            {Array.from({ length: ROWS }).map((_, r) => {
              const isOddRow = r % 2 === 1;
              return (
                <div
                  key={r}
                  className={`flex gap-1 sm:gap-1.5 ${
                    isOddRow ? "ml-4 sm:ml-7" : ""
                  }`}
                >
                  {Array.from({ length: COLS }).map((__, c) => {
                    const occupant = placements.find(
                      (p) => p.row === r && p.col === c
                    );
                    const champ = occupant
                      ? data?.champions[occupant.unit.unit_id]
                      : null;
                    const cost = champ?.cost ?? 1;
                    const frameClass = getCostFrameClass(cost);
                    const displayName =
                      champ?.name ??
                      occupant?.unit.unit_id.replace(/^DA_|^TFT\d+_/gi, "") ??
                      "";

                    const isSelected =
                      occupant && selectedUnitId === occupant.unit.unit_id;
                    const sharesSynergy =
                      occupant &&
                      hoveredUnitId &&
                      occupant.unit.unit_id !== hoveredUnitId &&
                      (champ?.traits ?? []).some((t) =>
                        hoveredTraits.includes(t)
                      );

                    return (
                      <div
                        key={`${r}-${c}`}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropOnHex(r, c)}
                        onClick={() =>
                          handleHexClick(r, c, occupant?.unit.unit_id)
                        }
                        className="relative flex flex-col items-center"
                      >
                        <div
                          className={`tft-hex relative flex h-10 w-9 sm:h-14 sm:w-13 items-center justify-center transition-all ${
                            isSelected
                              ? "bg-emerald-400 p-[3px] scale-105"
                              : occupant
                              ? sharesSynergy
                                ? "bg-[#8B5CF6] p-[3px] scale-105 shadow-[0_0_12px_rgba(139,92,246,0.7)]"
                                : "bg-white/20 p-[2px]"
                              : selectedUnitId
                              ? "bg-[#8B5CF6]/25 hover:bg-[#8B5CF6]/45 cursor-pointer"
                              : "bg-white/[0.06] hover:bg-[#8B5CF6]/30"
                          }`}
                        >
                          <div className="tft-hex flex h-full w-full items-center justify-center overflow-hidden bg-[#131420]">
                            {occupant ? (
                              <ChampionTooltip
                                unitId={occupant.unit.unit_id}
                                fallbackItems={occupant.unit.best_items}
                              >
                                <div
                                  draggable
                                  onDragStart={() =>
                                    setDraggedUnitId(occupant.unit.unit_id)
                                  }
                                  onDragEnd={() => setDraggedUnitId(null)}
                                  onMouseEnter={() =>
                                    setHoveredUnitId(occupant.unit.unit_id)
                                  }
                                  onMouseLeave={() => setHoveredUnitId(null)}
                                  className={`tft-hex relative h-9 w-8 sm:h-13 sm:w-12 cursor-grab active:cursor-grabbing ${frameClass}`}
                                >
                                  <div className="tft-hex relative z-10 h-full w-full overflow-hidden bg-[#0A0A10]">
                                    {champ?.icon ? (
                                      <img
                                        src={champ.icon}
                                        alt={champ.name}
                                        className="pointer-events-none h-full w-full object-cover"
                                      />
                                    ) : (
                                      <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-[#9CA3AF]">
                                        {displayName.slice(0, 3)}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </ChampionTooltip>
                            ) : (
                              <span className="text-[10px] text-white/15">•</span>
                            )}
                          </div>
                        </div>

                        {showNames && occupant && (
                          <span className="mt-0.5 max-w-[52px] truncate rounded bg-[#131420]/90 px-1 text-[9px] font-medium text-[#D1D5DB]">
                            {displayName}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Toggle "Mostrar nomes" logo abaixo do tabuleiro */}
      <div className="mt-3 flex items-center justify-center border-t border-white/[0.06] pt-2.5">
        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-[#9CA3AF] hover:text-[#F4F4F8]">
          <input
            type="checkbox"
            checked={showNames}
            onChange={(e) => setShowNames(e.target.checked)}
            className="accent-[#8B5CF6]"
          />
          <span>Mostrar nomes</span>
        </label>
      </div>
    </div>
  );
}
