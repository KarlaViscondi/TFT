"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getCostBorderClass } from "@/lib/cdragon/assets";
import type { CompCoreUnit } from "@/types/tft";

interface HexBoardProps {
  units: CompCoreUnit[];
}

interface BoardPlacement {
  row: number;
  col: number;
  unit: CompCoreUnit;
}

const ROWS = 4;
const COLS = 7;

function buildInitialPlacements(units: CompCoreUnit[]): BoardPlacement[] {
  const occupied = new Set<string>();
  const result: BoardPlacement[] = [];

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    let row = u.suggested_row ?? (u.is_carry ? 3 : 0);
    let col = u.suggested_col ?? (i % COLS);

    // Garante que não haja sobreposição
    while (occupied.has(`${row}-${col}`)) {
      col = (col + 1) % COLS;
      if (col === (u.suggested_col ?? 0)) {
        row = (row + 1) % ROWS;
      }
    }

    occupied.add(`${row}-${col}`);
    result.push({ row, col, unit: u });
  }

  return result;
}

export function HexBoard({ units }: HexBoardProps) {
  const { data } = useCDragon();
  const [placements, setPlacements] = useState<BoardPlacement[]>(() =>
    buildInitialPlacements(units)
  );
  const [hoveredUnitId, setHoveredUnitId] = useState<string | null>(null);
  const [draggedUnitId, setDraggedUnitId] = useState<string | null>(null);

  useEffect(() => {
    setPlacements(buildInitialPlacements(units));
  }, [units]);

  const hoveredTraits = hoveredUnitId
    ? data?.champions[hoveredUnitId]?.traits ?? []
    : [];

  const handleDropOnHex = (targetRow: number, targetCol: number) => {
    if (!draggedUnitId) return;

    setPlacements((prev) => {
      const draggedIdx = prev.findIndex((p) => p.unit.unit_id === draggedUnitId);
      if (draggedIdx === -1) return prev;

      const targetIdx = prev.findIndex(
        (p) => p.row === targetRow && p.col === targetCol
      );

      const next = [...prev];
      const draggedPos = { ...next[draggedIdx] };

      if (targetIdx !== -1) {
        // Troca de posição com a peça de destino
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

      return next;
    });

    setDraggedUnitId(null);
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0B0E16] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-bold text-slate-100">
            Tabuleiro Hexagonal Interativo (4×7)
          </h4>
          <p className="text-xs text-slate-400">
            Arraste e solte os campeões para testar posicionamentos. Passe o mouse para destacar sinergias.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPlacements(buildInitialPlacements(units))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Resetar
        </button>
      </div>

      {/* Sinergias do campeão em hover */}
      <div className="mb-3 min-h-[24px] flex flex-wrap items-center gap-1.5">
        {hoveredUnitId ? (
          <>
            <span className="text-xs font-semibold text-amber-300">
              {data?.champions[hoveredUnitId]?.name ?? hoveredUnitId}:
            </span>
            {hoveredTraits.map((trName) => (
              <span
                key={trName}
                className="rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] text-amber-200"
              >
                {trName}
              </span>
            ))}
          </>
        ) : (
          <span className="text-xs text-slate-500">
            Linha superior = Frontline (Tanques) • Linha inferior = Backline (Carries)
          </span>
        )}
      </div>

      {/* Grade Hexagonal 4x7 */}
      <div className="overflow-x-auto pb-2">
        <div className="mx-auto flex w-fit flex-col gap-1.5">
          {Array.from({ length: ROWS }).map((_, r) => {
            const isOddRow = r % 2 === 1;
            return (
              <div
                key={r}
                className={`flex gap-1.5 ${isOddRow ? "ml-7 sm:ml-8" : ""}`}
              >
                {Array.from({ length: COLS }).map((__, c) => {
                  const occupant = placements.find(
                    (p) => p.row === r && p.col === c
                  );
                  const champ = occupant
                    ? data?.champions[occupant.unit.unit_id]
                    : null;
                  const cost = champ?.cost ?? 1;
                  const borderClass = getCostBorderClass(cost);

                  const sharesSynergy =
                    occupant &&
                    hoveredUnitId &&
                    occupant.unit.unit_id !== hoveredUnitId &&
                    (champ?.traits ?? []).some((t) => hoveredTraits.includes(t));

                  return (
                    <div
                      key={`${r}-${c}`}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDropOnHex(r, c)}
                      className={`tft-hex relative flex h-14 w-13 sm:h-16 sm:w-14 items-center justify-center transition-all ${
                        occupant
                          ? sharesSynergy
                            ? "bg-amber-400/80 p-[3px] scale-105"
                            : "bg-slate-700 p-[2px]"
                          : "bg-slate-800/50 hover:bg-slate-700/60"
                      }`}
                    >
                      <div className="tft-hex flex h-full w-full items-center justify-center bg-[#141926] overflow-hidden">
                        {occupant ? (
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
                            title={champ?.name ?? occupant.unit.unit_id}
                            className={`relative h-full w-full cursor-grab active:cursor-grabbing border-2 ${borderClass} tft-hex`}
                          >
                            {champ?.icon ? (
                              <img
                                src={champ.icon}
                                alt={champ.name}
                                className="h-full w-full object-cover pointer-events-none"
                              />
                            ) : (
                              <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-300">
                                {occupant.unit.unit_id.slice(-4)}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-700">•</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
