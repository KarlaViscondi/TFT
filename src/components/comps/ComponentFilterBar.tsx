"use client";

import React from "react";
import { X } from "lucide-react";
import { useCDragon } from "@/components/providers/CDragonProvider";

interface ComponentFilterBarProps {
  selectedComponents: string[];
  onToggleComponent: (apiName: string) => void;
  onClear: () => void;
}

export function ComponentFilterBar({
  selectedComponents,
  onToggleComponent,
  onClear,
}: ComponentFilterBarProps) {
  const { data } = useCDragon();
  const components = data?.components ?? [];

  if (components.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#111520] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-amber-400">
            Componentes na Mão
          </span>
          <span className="text-xs text-slate-400">
            Selecione os componentes dropados para destacar comps compatíveis
          </span>
        </div>

        {selectedComponents.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-xs font-medium text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            Limpar ({selectedComponents.length})
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {components.map((comp) => {
          const active = selectedComponents.includes(comp.apiName);
          return (
            <button
              key={comp.apiName}
              type="button"
              onClick={() => onToggleComponent(comp.apiName)}
              title={comp.name}
              className={`group flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-all ${
                active
                  ? "border-amber-400 bg-amber-500/15 text-amber-200 shadow-sm shadow-amber-500/20"
                  : "border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500 hover:bg-slate-800"
              }`}
            >
              <img
                src={comp.icon}
                alt={comp.name}
                className="h-5 w-5 rounded border border-slate-700 object-cover"
              />
              <span className="hidden sm:inline">{comp.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
