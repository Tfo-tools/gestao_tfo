"use client";

import { useEffect, useMemo } from "react";
import { calcularMutuo } from "@/lib/valuation-metodos";

export type MutuoUIEntradas = {
  cap?: number | null;
  desconto?: number;
  proximaPreMoney?: number | null;
};

function brl(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

/** Valor que entra no Football Field: o valuation de conversão (pré-money de referência). */
export function valorMutuo(e: MutuoUIEntradas): number | null {
  return calcularMutuo({
    cap: e.cap ?? 0,
    desconto: e.desconto ?? 0,
    proximaPreMoney: e.proximaPreMoney ?? null,
  }).valorConversao;
}

export function MetodoMutuo({
  entradas,
  onChange,
}: {
  entradas: MutuoUIEntradas;
  onChange: (entradas: MutuoUIEntradas, valor: number | null) => void;
}) {
  const cap = entradas.cap ?? null;
  const desconto = entradas.desconto ?? 0.2;
  const proximaPreMoney = entradas.proximaPreMoney ?? null;

  const r = useMemo(
    () => calcularMutuo({ cap: cap ?? 0, desconto, proximaPreMoney }),
    [cap, desconto, proximaPreMoney],
  );
  const valor = r.valorConversao;

  useEffect(() => {
    onChange({ cap, desconto, proximaPreMoney }, valor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valor]);

  const set = (patch: Partial<MutuoUIEntradas>) =>
    onChange({ cap, desconto, proximaPreMoney, ...patch }, valor);

  const pct = Math.round(desconto * 100);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[11.5px] text-text-muted">
        Para adiar a discussão de valuation: o investidor empresta agora e a dívida vira participação na próxima rodada,
        limitada por um teto (cap) e com um desconto. O valor de referência é o teto — ou a conversão pelo desconto, se a
        próxima rodada sair abaixo do teto.
      </p>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Teto do valuation (cap)</span>
          <input
            type="number"
            step="100000"
            min="0"
            value={cap ?? ""}
            onChange={(e) => set({ cap: e.target.value === "" ? null : Number(e.target.value) })}
            className="input w-[160px]"
            placeholder="R$ —"
          />
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Desconto na conversão</span>
          <div className="flex items-center gap-1">
            <input
              type="number"
              step="1"
              min="0"
              max="100"
              value={pct}
              onChange={(e) => set({ desconto: (e.target.value === "" ? 0 : Number(e.target.value)) / 100 })}
              className="input w-[90px]"
            />
            <span className="text-[12px] text-text-muted">%</span>
          </div>
          <span className="text-[9.5px] text-text-faint">defina conforme o combinado — sem referência nacional fechada</span>
        </label>
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-text-faint">Pré-money estimado da próxima rodada (opcional)</span>
          <input
            type="number"
            step="100000"
            min="0"
            value={proximaPreMoney ?? ""}
            onChange={(e) => set({ proximaPreMoney: e.target.value === "" ? null : Number(e.target.value) })}
            className="input w-[200px]"
            placeholder="R$ —"
          />
        </label>
      </div>

      {r.valorConversao != null ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-primary-soft bg-primary-soft/40 p-3">
            <div className="text-[10px] text-text-faint">Valuation de conversão (referência)</div>
            <div className="font-mono text-[15px] font-semibold text-primary-deep">{brl(r.valorConversao)}</div>
            <div className="mt-0.5 text-[9.5px] text-text-faint">
              {r.valorPorDesconto != null ? "menor entre o teto e a conversão por desconto" : "o teto (cap)"} · entra na faixa
            </div>
          </div>
          {r.valorPorDesconto != null && (
            <div className="rounded-lg border border-border-soft bg-bg p-3">
              <div className="text-[10px] text-text-faint">Se converter pelo desconto</div>
              <div className="font-mono text-[15px] font-semibold">{brl(r.valorPorDesconto)}</div>
              <div className="mt-0.5 text-[9.5px] text-text-faint">próxima rodada × (1 − desconto)</div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg bg-bg px-3 py-2 text-[11.5px] text-text-faint">
          Informe ao menos o teto (cap) para ter o valor de referência.
        </div>
      )}
    </div>
  );
}
