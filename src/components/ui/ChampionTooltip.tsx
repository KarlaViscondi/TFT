"use client";

import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Coins, Droplets } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";
import { getCostFrameClass, resolveItem } from "@/lib/cdragon/assets";
import { ItemImage } from "./ItemImage";

interface ChampionTooltipProps {
  unitId: string;
  fallbackItems?: string[];
  children: React.ReactNode;
}

interface TooltipCoords {
  left: number;
  top: number;
  ready: boolean;
}

const TOOLTIP_WIDTH = 304;
const MARGIN = 12;
const GAP = 12;

export function ChampionTooltip({
  unitId,
  fallbackItems = [],
  children,
}: ChampionTooltipProps) {
  const { data, unitBestItems } = useCDragon();
  const triggerRef = useRef<HTMLDivElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords>({
    left: 0,
    top: 0,
    ready: false,
  });
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !tooltipRef.current) return;

    const anchorRect = triggerRef.current.getBoundingClientRect();
    const ttRect = tooltipRef.current.getBoundingClientRect();
    const ttWidth = ttRect.width || TOOLTIP_WIDTH;
    const ttHeight = ttRect.height;

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchorRect.left + anchorRect.width / 2 - ttWidth / 2;
    let top = 0;

    if (anchorRect.top - ttHeight - GAP >= MARGIN) {
      // Cabe acima
      top = anchorRect.top - ttHeight - GAP;
    } else if (anchorRect.bottom + ttHeight + GAP <= vh - MARGIN) {
      // Cabe abaixo
      top = anchorRect.bottom + GAP;
    } else {
      // Abre ao lado (direita ou esquerda, onde houver mais espaço)
      const spaceRight = vw - anchorRect.right;
      const spaceLeft = anchorRect.left;
      if (spaceRight >= spaceLeft) {
        left = anchorRect.right + GAP;
      } else {
        left = anchorRect.left - ttWidth - GAP;
      }
      top = anchorRect.top + anchorRect.height / 2 - ttHeight / 2;
    }

    // Clamp estrito dentro do viewport
    const clampedLeft = Math.max(
      MARGIN,
      Math.min(left, vw - ttWidth - MARGIN)
    );
    const maxTop = Math.max(MARGIN, vh - ttHeight - MARGIN);
    const clampedTop = Math.max(MARGIN, Math.min(top, maxTop));

    setCoords({ left: clampedLeft, top: clampedTop, ready: true });
  }, [open, unitId]);

  const handleOpen = () => {
    setCoords((prev) => ({ ...prev, ready: false }));
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  const champ = data?.champions[unitId];
  if (!champ) {
    return <>{children}</>;
  }

  const cost = champ.cost ?? 1;
  const frameClass = getCostFrameClass(cost);
  const manaMax = champ.stats?.mana ?? 0;
  const manaInit = champ.stats?.initialMana ?? 0;

  // Prioriza best_items de unit_stats; fallback para itens da comp
  const statsItems = unitBestItems[unitId];
  const bestItems = (
    statsItems && statsItems.length > 0 ? statsItems : fallbackItems
  ).slice(0, 3);

  return (
    <>
      <div
        ref={triggerRef}
        className="inline-flex"
        onMouseEnter={handleOpen}
        onMouseLeave={handleClose}
        onFocus={handleOpen}
        onBlur={handleClose}
      >
        {children}
      </div>

      {mounted &&
        open &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{
              position: "fixed",
              left: coords.left,
              top: coords.top,
              width: TOOLTIP_WIDTH,
              opacity: coords.ready ? 1 : 0,
            }}
            className="pointer-events-none z-[100] max-h-[calc(100vh-24px)] overflow-y-auto rounded-xl border border-[#8B5CF6]/35 bg-[#131420]/95 p-3.5 text-left shadow-2xl shadow-black/85 backdrop-blur-md transition-opacity duration-75"
          >
            {/* Cabeçalho: Ícone, Nome, Custo em Ouro, Traits e Mana */}
            <div className="flex items-start gap-2.5 border-b border-white/[0.08] pb-2.5">
              <div className={`h-11 w-11 shrink-0 rounded-lg ${frameClass}`}>
                <div className="relative z-10 h-full w-full overflow-hidden rounded-[6px] bg-[#0A0A10]">
                  {champ.icon && (
                    <img
                      src={champ.icon}
                      alt={champ.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-[#F4F4F8]">
                    {champ.name}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {manaMax > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded border border-white/[0.08] bg-[#0A0A10] px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                        <Droplets className="h-2.5 w-2.5" />
                        {manaInit}/{manaMax}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                        cost >= 6
                          ? "bg-gradient-to-r from-[#FFFFFF] via-[#67E8F9] to-[#F0ABFC] text-slate-950 shadow-sm shadow-[#67E8F9]/30"
                          : "border border-white/[0.08] bg-[#0A0A10] text-amber-300"
                      }`}
                    >
                      <Coins className="h-2.5 w-2.5" />
                      {cost}
                    </span>
                  </div>
                </div>

                {champ.traits.length > 0 && (
                  <p className="mt-0.5 truncate text-[11px] font-medium text-[#C4B5FD]">
                    {champ.traits.join(" • ")}
                  </p>
                )}
              </div>
            </div>

            {/* Habilidade */}
            {champ.ability && (champ.ability.name || champ.ability.formattedDesc) && (
              <div className="mt-2.5">
                {champ.ability.name && (
                  <p className="text-xs font-bold text-[#C4B5FD]">
                    {champ.ability.name}
                  </p>
                )}
                {champ.ability.formattedDesc && (
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#D1D5DB]">
                    {champ.ability.formattedDesc}
                  </p>
                )}
              </div>
            )}

            {/* Melhores Itens (BiS) */}
            {bestItems.length > 0 && (
              <div className="mt-3 border-t border-white/[0.08] pt-2.5">
                <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9CA3AF]">
                  Melhores Itens (BiS)
                </p>
                <div className="space-y-1.5">
                  {bestItems.map((itemId, idx) => {
                    const itemInfo = resolveItem(itemId, data?.items);
                    return (
                      <div
                        key={`${itemId}-${idx}`}
                        className="flex items-center gap-2"
                      >
                        <ItemImage
                          itemId={itemId}
                          src={itemInfo?.icon}
                          alt={itemInfo?.name ?? itemId}
                          size={20}
                        />
                        <span className="truncate text-xs font-medium text-[#F4F4F8]">
                          {itemInfo?.name ?? itemId}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
