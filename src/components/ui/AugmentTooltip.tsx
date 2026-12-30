"use client";

import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { AugmentCategory, AugmentTier, CDragonAugment } from "@/types/tft";
import { AugmentIcon } from "./AugmentIcon";

interface AugmentTooltipProps {
  augment: CDragonAugment;
  children: React.ReactNode;
}

interface TooltipCoords {
  left: number;
  top: number;
  ready: boolean;
}

const TOOLTIP_WIDTH = 296;
const MARGIN = 12;
const GAP = 10;

const TIER_LABEL: Record<AugmentTier, { text: string; badgeClass: string }> = {
  silver: {
    text: "Prata",
    badgeClass: "border-slate-400/50 bg-slate-400/15 text-slate-200",
  },
  gold: {
    text: "Ouro",
    badgeClass: "border-amber-400/50 bg-amber-400/15 text-amber-300",
  },
  prismatic: {
    text: "Prismático",
    badgeClass:
      "border-cyan-400/50 bg-gradient-to-r from-cyan-500/20 via-purple-500/20 to-pink-500/20 text-cyan-200",
  },
};

const CATEGORY_LABEL: Record<AugmentCategory, string> = {
  trait: "Trait / Emblema",
  econ: "Economia",
  reroll: "Reroll",
  items: "Itens",
  combat_ap: "Combate AP",
  combat_ad: "Combate AD",
  combat_tank: "Combate Tanque",
  combat_general: "Combate",
};

export function AugmentTooltip({ augment, children }: AugmentTooltipProps) {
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
      top = anchorRect.top - ttHeight - GAP;
    } else if (anchorRect.bottom + ttHeight + GAP <= vh - MARGIN) {
      top = anchorRect.bottom + GAP;
    } else {
      const spaceRight = vw - anchorRect.right;
      const spaceLeft = anchorRect.left;
      left =
        spaceRight >= spaceLeft
          ? anchorRect.right + GAP
          : anchorRect.left - ttWidth - GAP;
      top = anchorRect.top + anchorRect.height / 2 - ttHeight / 2;
    }

    const clampedLeft = Math.max(
      MARGIN,
      Math.min(left, vw - ttWidth - MARGIN)
    );
    const maxTop = Math.max(MARGIN, vh - ttHeight - MARGIN);
    const clampedTop = Math.max(MARGIN, Math.min(top, maxTop));

    setCoords({ left: clampedLeft, top: clampedTop, ready: true });
  }, [open, augment.apiName]);

  const handleOpen = () => {
    setCoords((prev) => ({ ...prev, ready: false }));
    setOpen(true);
  };

  const handleClose = () => {
    setOpen(false);
  };

  const tierInfo = TIER_LABEL[augment.tier];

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
            <div className="flex items-start gap-2.5 border-b border-white/[0.08] pb-2.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#131420]">
                <AugmentIcon augment={augment} size={36} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-[#F4F4F8] leading-snug">
                  {augment.name}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${tierInfo.badgeClass}`}
                  >
                    {tierInfo.text}
                  </span>
                  <span className="rounded border border-white/[0.08] bg-[#0A0A10] px-1.5 py-0.5 text-[10px] font-medium text-[#C4B5FD]">
                    {CATEGORY_LABEL[augment.category]}
                  </span>
                </div>
              </div>
            </div>

            {augment.formattedDesc && (
              <p className="mt-2.5 whitespace-pre-line text-xs leading-relaxed text-[#D1D5DB]">
                {augment.formattedDesc}
              </p>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
