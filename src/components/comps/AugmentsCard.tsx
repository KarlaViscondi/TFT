"use client";

import React from "react";
import { Coins, Dices, Package, Shield, Sparkles, Swords } from "lucide-react";
import type { AugmentTier, CDragonAugment } from "@/types/tft";
import { AugmentIcon } from "@/components/ui/AugmentIcon";
import { AugmentTooltip } from "@/components/ui/AugmentTooltip";

interface AugmentsCardProps {
  augments: CDragonAugment[];
  priorities: string[];
}

function getPriorityIcon(label: string) {
  const l = label.toLowerCase();
  if (l.includes("reroll")) return <Dices className="h-3 w-3 shrink-0 text-[#C4B5FD]" />;
  if (l.includes("econ")) return <Coins className="h-3 w-3 shrink-0 text-amber-300" />;
  if (l.includes("iten")) return <Package className="h-3 w-3 shrink-0 text-sky-300" />;
  if (l.includes("trait")) return <Sparkles className="h-3 w-3 shrink-0 text-[#A78BFA]" />;
  if (l.includes("tanque")) return <Shield className="h-3 w-3 shrink-0 text-emerald-300" />;
  return <Swords className="h-3 w-3 shrink-0 text-rose-300" />;
}

const GLOW_BY_TIER: Record<AugmentTier, string> = {
  silver:
    "bg-[radial-gradient(circle,rgba(203,213,225,0.22)_0%,transparent_70%)]",
  gold: "bg-[radial-gradient(circle,rgba(245,158,11,0.28)_0%,transparent_70%)]",
  prismatic:
    "bg-[radial-gradient(circle,rgba(168,85,247,0.34)_0%,rgba(34,211,238,0.14)_45%,transparent_72%)]",
};

export function AugmentsCard({ augments, priorities }: AugmentsCardProps) {
  if (augments.length === 0) return null;

  return (
    <div className="rounded-xl border border-white/[0.08] bg-[#131420] p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
          Augments
        </h4>
        <div className="flex items-center gap-2 text-[10px] text-[#9CA3AF]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#94A3B8]" />
            Prata
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
            Ouro
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-gradient-to-r from-[#22D3EE] via-[#A855F7] to-[#EC4899]" />
            Prism.
          </span>
        </div>
      </div>

      {/* Grade 4x2 limpa estilo TFTAcademy: mix-blend-screen no próprio AugmentIcon sem stacking context no pai */}
      <div className="grid grid-cols-4 gap-3 place-items-center py-1.5">
        {augments.slice(0, 8).map((aug) => (
          <AugmentTooltip key={aug.apiName} augment={aug}>
            <div className="relative flex h-12 w-12 items-center justify-center">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-[-4px] rounded-full ${
                  GLOW_BY_TIER[aug.tier]
                }`}
              />
              <AugmentIcon
                augment={aug}
                size={44}
                className="transition-transform duration-200 hover:scale-110"
              />
            </div>
          </AugmentTooltip>
        ))}
      </div>

      {/* Rodapé com barra de prioridade em 1 linha */}
      {priorities.length > 0 && (
        <div className="mt-3.5 flex flex-nowrap items-center justify-center gap-1 border-t border-white/[0.06] pt-3 text-xs overflow-x-auto">
          {priorities.map((prio, idx) => (
            <React.Fragment key={prio}>
              {idx > 0 && <span className="text-[#6B7280] shrink-0">▸</span>}
              <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-white/[0.08] bg-[#0A0A10] px-2 py-0.5 font-semibold text-[#F4F4F8]">
                {getPriorityIcon(prio)}
                <span>{prio}</span>
              </span>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
