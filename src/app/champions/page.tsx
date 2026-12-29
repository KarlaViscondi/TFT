import React from "react";
import { ChampionsView } from "@/components/champions/ChampionsView";

export default function ChampionsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-50">
          Estatísticas de Campeões
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Desempenho individual por custo, trait, região e os 3 melhores itens equipados.
        </p>
      </div>

      <ChampionsView />
    </div>
  );
}
