"use client";

import { useState } from "react";

/** Compra em dólar: marca, guarda o preço em US$ e o IOF. O "Valor pago" continua sendo o R$ que veio
 * no cartão (com IOF); com a PTAX do dia da compra, o sistema calcula o spread do cartão. */
export function CamposDolar({
  valorUsd,
  iof,
  ptax,
  spread,
  recorrente = false,
}: {
  valorUsd?: number | null;
  iof?: number | null;
  ptax?: number | null;
  spread?: number | null;
  recorrente?: boolean;
}) {
  const [ativo, setAtivo] = useState(valorUsd != null);
  return (
    <div className="rounded-lg border border-border-soft bg-bg px-3 py-2.5">
      <input type="hidden" name="campos_dolar" value="1" />
      <label className="flex items-center gap-2 text-[12.5px]">
        <input name="em_dolar" type="checkbox" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} className="h-4 w-4 rounded border-border" />
        Cobrado em dólar
      </label>
      {ativo && (
        <div className="mt-2 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[11.5px] font-medium text-text-muted">Preço em US$ {recorrente ? "(da assinatura)" : ""}</label>
            <input name="valor_usd" type="number" step="0.01" min="0" defaultValue={valorUsd ?? ""} required className="input" placeholder="0,00" />
          </div>
          {!recorrente && (
            <div>
              <label className="mb-1 block text-[11.5px] font-medium text-text-muted">IOF cobrado em R$ (opcional)</label>
              <input name="iof" type="number" step="0.01" min="0" defaultValue={iof ?? ""} className="input" placeholder="0,00" />
            </div>
          )}
          <p className="col-span-2 text-[10.5px] text-text-faint">
            {recorrente
              ? "Cada mês, ao conferir o lançamento, coloque no Valor pago o R$ que veio no cartão: o sistema calcula o spread do cartão."
              : "Valor pago = total em R$ que veio no cartão, com IOF. Sem IOF informado, o sistema considera 3,5% dentro do valor. Com a PTAX do dia da compra, ele calcula o spread do cartão, que o plano usa para projetar os custos em dólar."}
          </p>
          {ptax != null && (
            <p className="col-span-2 text-[11px] text-text-muted">
              PTAX do dia: R$ {ptax.toLocaleString("pt-BR", { minimumFractionDigits: 4 })}
              {spread != null && <> · spread do cartão: {(spread * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</>}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
