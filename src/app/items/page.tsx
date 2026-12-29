import React from "react";
import { ItemsView } from "@/components/items/ItemsView";

export default function ItemsPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-50">
          Estatísticas de Itens & Receitas
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Receitas completas, AVP, Top 4% e melhores portadores para cada item.
        </p>
      </div>

      <ItemsView />
    </div>
  );
}
