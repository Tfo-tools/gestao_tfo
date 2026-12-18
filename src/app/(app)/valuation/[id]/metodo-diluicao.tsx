"use client";

import { useEffect, useMemo } from "react";
import { FAIXA_MERCADO } from "@/lib/valuation";
import { calcularDiluicao } from "@/lib/valuation-metodos";

export type DiluicaoUIEntradas = { aporte?: number | null; participacao?: number };

function brl(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

/** Valor que entra no Football Field: o pré-money. */
export function valorDiluicao(e: DiluicaoUIEntradas): number | null {
  return calcularDiluicao({ aporte: e.aporte ?? 0, participacao: e.participacao ?? 0 }).preMoney;
}

export function MetodoDiluicao({
  entradas,
  onChange,
}: {
  entradas: DiluicaoUIEntradas;
  onChange: (entradas: DiluicaoUIEntradas, valor: number | null) => void;
}) {
  const aporte = entradas.aporte ?? null;
  const participacao = entradas.participacao ?? 0.15;

  const r = useMemo(
    () => calcularDiluicao({ aporte: aporte ?? 0, participacao }),
    [aporte, participacao],
  );
  const valor = r.preMoney;

  useEffect(() => {
    onChange({ aporte, participacao }, valor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  const set = (patch: Partial<DiluicaoUIEntradas>) => onChange({ aporte, participacao, ...patch }, valor);

  const pct = Math.round(participacao * 100);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11.5px] text-text-muted">
        O jeito mais direto: você diz quanto o investidor aporta e que fatia ele leva. A conta devolve o valuation da empresa.
        É assim que a maioria das rodadas iniciais fecha na prática.
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Quanto o investidor vai aportar?</span>
          <input
            type="number"
            step="10000"
            min="0"
            value={aporte ?? ""}
            onChange={(e) => set({ aporte: e.target.value === "" ? null : Number(e.target.value) })}
            className="input w-[160px]"
            placeholder="R$ —"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Que participação ele recebe?</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              value={pct}
              onChange={(e) => set({ participacao: (e.target.value === "" ? 0 : Number(e.target.value)) / 100 })}
              className="input w-[90px]"
            />
            <span className="text-[12px] text-text-muted">%</span>
          </div>
          <span className="text-[9.5px] text-text-faint">{FAIXA_MERCADO.diluicao_participacao}</span>
        </label>
      </div>

      {r.preMoney != null ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border-soft bg-bg p-3">
            <div className="text-[10px] text-text-faint">Valuation pós-aporte (post-money)</div>
            <div className="font-mono text-[15px] font-semibold">{brl(r.postMoney)}</div>
            <div className="mt-0.5 text-[9.5px] text-text-faint">aporte ÷ participação</div>
          </div>
          <div className="rounded-lg border border-primary-soft bg-primary-soft/40 p-3">
            <div className="text-[10px] text-text-faint">Valuation pré-aporte (pré-money)</div>
            <div className="font-mono text-[15px] font-semibold text-primary-deep">{brl(r.preMoney)}</div>
            <div className="mt-0.5 text-[9.5px] text-text-faint">post − aporte · é o que entra na faixa</div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg bg-bg px-3 py-2 text-[11.5px] text-text-faint">
          Informe o aporte e a participação (maior que zero) para calcular.
        </div>
      )}
    </div>
  );
}
