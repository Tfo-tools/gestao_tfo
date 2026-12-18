"use client";

import { calcularRfs, NIVEIS_RFS, RISCOS_RFS, type NivelRfs, type RfsEntradas } from "@/lib/valuation-metodos";
import { premissaValor, type EstagioValuation, type Premissa } from "@/lib/valuation";

export type RfsUIEntradas = { niveis: Record<string, NivelRfs> };

function brl(v: number) {
  const s = Math.abs(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  return v < 0 ? `− ${s}` : s;
}

export function MetodoRfs({
  premissas,
  estagio,
  entradas,
  onChange,
}: {
  premissas: Premissa[];
  estagio: EstagioValuation;
  entradas: RfsUIEntradas;
  onChange: (entradas: RfsUIEntradas, valor: number) => void;
}) {
  const base = premissaValor(premissas, "mediana_pre_money", "mediana", estagio) ?? 0;
  const calc: RfsEntradas = { base, niveis: entradas.niveis };
  const r = calcularRfs(calc, premissas);

  function setNivel(chave: string, nivel: NivelRfs) {
    const niveis = { ...entradas.niveis, [chave]: nivel };
    const res = calcularRfs({ base, niveis }, premissas);
    onChange({ niveis }, res.valor);
  }

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[11px] text-text-muted">
        Base = mediana regional ({estagio}): <span className="font-mono font-semibold">{brl(base)}</span>{" "}
        <span className="rounded bg-warning-soft px-1 py-0.5 text-[10px] font-medium text-warning">a validar</span>. Cada risco
        ajusta a base para cima ou para baixo.
      </p>
      <div className="grid gap-1.5 md:grid-cols-2">
        {RISCOS_RFS.map((risco) => {
          const d = r.detalhe.find((x) => x.chave === risco.chave);
          const nivel = entradas.niveis[risco.chave] ?? "neutro";
          return (
            <div key={risco.chave} className="flex items-center justify-between gap-2 rounded-md border border-border-soft px-2.5 py-1.5">
              <span className="text-[11.5px]">{risco.label}</span>
              <div className="flex items-center gap-2">
                <select
                  value={nivel}
                  onChange={(e) => setNivel(risco.chave, e.target.value as NivelRfs)}
                  className="input w-[150px] text-[11px]"
                >
                  {NIVEIS_RFS.map((n) => (
                    <option key={n.chave} value={n.chave}>
                      {n.label}
                    </option>
                  ))}
                </select>
                <span className="w-[72px] text-right font-mono text-[10.5px] text-text-muted">
                  {d && d.ajuste !== 0 ? brl(d.ajuste) : "—"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
        <span className="text-text-muted">
          Ajuste total: <span className="font-mono font-semibold">{brl(r.ajusteTotal)}</span>
        </span>
        <span className="text-text-muted">
          Pré-money RFS: <span className="font-mono font-semibold text-primary-deep">{brl(r.valor)}</span>
        </span>
      </div>
    </div>
  );
}
