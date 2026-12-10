"use client";

import { rotuloMes, type MesPlano } from "@/lib/plano-mestre";

export type Visao = "ano" | "mes";
export type Coluna = { rotulo: string; meses: MesPlano[] };

/** Colunas da grade: um ano por coluna, ou um mês por coluna (agrupados por fase no cabeçalho). */
export function montarColunas(meses: MesPlano[], visao: Visao): Coluna[] {
  if (visao === "mes") return meses.map((m) => ({ rotulo: rotuloMes(m.mes), meses: [m] }));
  const anos = new Map<string, MesPlano[]>();
  for (const m of meses) {
    const a = m.mes.slice(0, 4);
    anos.set(a, [...(anos.get(a) ?? []), m]);
  }
  return [...anos.entries()].map(([a, ms]) => ({ rotulo: ms.length === 12 ? a : `${a} (${rotuloMes(ms[0].mes)}–${rotuloMes(ms[ms.length - 1].mes)})`, meses: ms }));
}

export const somaCol = (c: Coluna, f: (m: MesPlano) => number) => c.meses.reduce((s, m) => s + f(m), 0);
export const ultimoCol = <T,>(c: Coluna, f: (m: MesPlano) => T) => f(c.meses[c.meses.length - 1]);

export function BotoesVisao({ visao, onChange }: { visao: Visao; onChange: (v: Visao) => void }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <button onClick={() => onChange("ano")} className={`rounded-md px-3 py-1.5 ${visao === "ano" ? "bg-wine-deep text-white" : "border border-border"}`}>
        Por ano
      </button>
      <button onClick={() => onChange("mes")} className={`rounded-md px-3 py-1.5 ${visao === "mes" ? "bg-wine-deep text-white" : "border border-border"}`}>
        Mês a mês
      </button>
    </div>
  );
}

/** Cabeçalho da grade. No mês a mês, uma linha de cima agrupa os meses pela fase do plano. */
export function CabecalhoGrade({ colunas, visao, primeira = "", extra = 0 }: { colunas: Coluna[]; visao: Visao; primeira?: string; extra?: number }) {
  const grupos: { fase: string; n: number }[] = [];
  if (visao === "mes") {
    for (const c of colunas) {
      const f = c.meses[0].fase ?? "—";
      const u = grupos[grupos.length - 1];
      if (u && u.fase === f) u.n++;
      else grupos.push({ fase: f, n: 1 });
    }
  }
  return (
    <thead>
      {visao === "mes" && (
        <tr className="text-[10.5px] text-text-muted">
          <th className="sticky left-0 z-10 bg-surface" />
          {grupos.map((g, i) => (
            <th key={i} colSpan={g.n} className="border-b border-l border-border-soft bg-cream/40 px-2 py-1 text-left font-semibold uppercase tracking-wide">
              {g.fase}
            </th>
          ))}
          {extra > 0 && <th colSpan={extra} />}
        </tr>
      )}
      <tr className="border-b border-border text-[11px] text-text-muted">
        <th className="sticky left-0 z-10 bg-surface py-2 text-left font-medium">{primeira}</th>
        {colunas.map((c) => (
          <th key={c.rotulo} className="whitespace-nowrap px-2 text-right font-medium">
            {c.rotulo}
          </th>
        ))}
        {extra > 0 && <th colSpan={extra} />}
      </tr>
    </thead>
  );
}
