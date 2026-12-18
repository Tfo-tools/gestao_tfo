"use client";

import { useEffect, useMemo } from "react";
import { FAIXA_MERCADO, premissaValor, type Premissa } from "@/lib/valuation";
import { calcularMultiploReceita } from "@/lib/valuation-metodos";
import type { ArrAno } from "./metodo-vcm";

export type MultiploReceitaUIEntradas = { ano?: number; multMin?: number; multMax?: number };

function brl(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

function resolver(entradas: MultiploReceitaUIEntradas, premissas: Premissa[], arrPorAno: ArrAno[], anoReferencia: number) {
  const multMinPad = premissaValor(premissas, "multiplo_saida", "ev_receita_min") ?? 3;
  const multMaxPad = premissaValor(premissas, "multiplo_saida", "ev_receita_max") ?? 8;
  const comArr = arrPorAno.filter((a) => a.arr > 0);
  const anoPadrao = comArr.find((a) => a.ano >= anoReferencia)?.ano ?? comArr.at(-1)?.ano ?? anoReferencia;
  const ano = entradas.ano ?? anoPadrao;
  const multMin = entradas.multMin ?? multMinPad;
  const multMax = entradas.multMax ?? multMaxPad;
  const arr = arrPorAno.find((a) => a.ano === ano)?.arr ?? null;
  const res = arr != null ? calcularMultiploReceita({ arr, multMin, multMax }) : null;
  return { ano, multMin, multMax, arr, res, multMinPad, multMaxPad };
}

/** Valor que entra no Football Field: o ponto médio da faixa. */
export function valorMultiploReceita(
  entradas: MultiploReceitaUIEntradas,
  premissas: Premissa[],
  arrPorAno: ArrAno[],
  anoReferencia: number,
): number | null {
  return resolver(entradas, premissas, arrPorAno, anoReferencia).res?.medio ?? null;
}

export function MetodoMultiploReceita({
  premissas,
  arrPorAno,
  anoReferencia,
  entradas,
  onChange,
}: {
  premissas: Premissa[];
  arrPorAno: ArrAno[];
  anoReferencia: number;
  entradas: MultiploReceitaUIEntradas;
  onChange: (entradas: MultiploReceitaUIEntradas, valor: number | null) => void;
}) {
  const d = useMemo(
    () => resolver(entradas, premissas, arrPorAno, anoReferencia),
    [entradas, premissas, arrPorAno, anoReferencia],
  );
  const valor = d.res?.medio ?? null;

  useEffect(() => {
    onChange({ ano: d.ano, multMin: d.multMin, multMax: d.multMax }, valor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  const set = (patch: Partial<MultiploReceitaUIEntradas>) =>
    onChange({ ano: d.ano, multMin: d.multMin, multMax: d.multMax, ...patch }, valor);

  const anosDisponiveis = arrPorAno.filter((a) => a.arr > 0);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11.5px] text-text-muted">
        Multiplica a <span className="font-medium">receita recorrente anual (ARR) do plano</span> por um múltiplo do setor. É o
        método mais comum para SaaS que já fatura de forma recorrente. O múltiplo você ajusta; o ARR vem do planejamento.
      </p>

      {anosDisponiveis.length === 0 && (
        <div className="rounded-lg bg-warning-soft px-3 py-2 text-[11.5px] text-warning">
          O plano selecionado ainda não tem ARR projetado para puxar. Preencha a projeção de produtos no Plano primeiro.
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Ano do ARR (do plano)</span>
          <select value={d.ano} onChange={(e) => set({ ano: Number(e.target.value) })} className="input w-[120px]">
            {anosDisponiveis.map((a) => (
              <option key={a.ano} value={a.ano}>
                {a.ano}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">ARR do ano escolhido</span>
          <span className="font-mono text-[14px] font-semibold">{brl(d.arr)}</span>
        </div>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Múltiplo mín.</span>
          <input
            type="number"
            step="0.5"
            min="0"
            value={d.multMin}
            onChange={(e) => set({ multMin: Number(e.target.value) })}
            className="input w-[90px]"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Múltiplo máx.</span>
          <input
            type="number"
            step="0.5"
            min="0"
            value={d.multMax}
            onChange={(e) => set({ multMax: Number(e.target.value) })}
            className="input w-[90px]"
          />
          <span className="text-[9.5px] text-text-faint">{FAIXA_MERCADO.multiplo_receita}</span>
        </label>
      </div>

      {d.res ? (
        <div className="rounded-lg border border-primary-soft bg-primary-soft/40 p-3">
          <div className="text-[10px] text-text-faint">Valuation por múltiplo de receita</div>
          <div className="font-mono text-[15px] font-semibold text-primary-deep">
            {brl(d.res.min)} <span className="text-text-faint">–</span> {brl(d.res.max)}
          </div>
          <div className="mt-0.5 text-[9.5px] text-text-faint">
            ARR × {d.multMin}×–{d.multMax}× · entra na faixa pelo ponto médio {brl(d.res.medio)}
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-bg px-3 py-2 text-[11.5px] text-text-faint">
          Escolha um ano com ARR projetado no plano para calcular.
        </div>
      )}
    </div>
  );
}
