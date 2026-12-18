"use client";

import { LABEL_GRAU, PESO_GRAU, PILARES_BERKUS, type GrauPilar } from "@/lib/valuation-berkus";
import { premissaValor, type Premissa } from "@/lib/valuation";

export type BerkusEntradas = { pilares: Record<string, { grau: GrauPilar; obs: string }> };

function brl(v: number) {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

/** Berkus com as escalas do cadastro de premissas (editáveis), e não com constantes fixas. */
export function calcularBerkusPremissas(entradas: BerkusEntradas, premissas: Premissa[]): number {
  const maxPilar = premissaValor(premissas, "escala_berkus", "valor_maximo_pilar") ?? 500000;
  const teto = premissaValor(premissas, "escala_berkus", "teto") ?? 2500000;
  let soma = 0;
  for (const p of PILARES_BERKUS) {
    const grau = entradas.pilares[p.chave]?.grau ?? "nenhum";
    soma += maxPilar * PESO_GRAU[grau];
  }
  return Math.min(soma, teto);
}

export function MetodoBerkus({
  premissas,
  entradas,
  onChange,
}: {
  premissas: Premissa[];
  entradas: BerkusEntradas;
  onChange: (entradas: BerkusEntradas, valor: number) => void;
}) {
  const maxPilar = premissaValor(premissas, "escala_berkus", "valor_maximo_pilar") ?? 500000;

  function set(chave: string, patch: Partial<{ grau: GrauPilar; obs: string }>) {
    const atual = entradas.pilares[chave] ?? { grau: "nenhum" as GrauPilar, obs: "" };
    const novas: BerkusEntradas = { pilares: { ...entradas.pilares, [chave]: { ...atual, ...patch } } };
    onChange(novas, calcularBerkusPremissas(novas, premissas));
  }

  return (
    <div className="flex flex-col gap-2">
      {PILARES_BERKUS.map((p) => {
        const r = entradas.pilares[p.chave] ?? { grau: "nenhum" as GrauPilar, obs: "" };
        return (
          <div key={p.chave} className="rounded-md border border-border-soft p-3">
            <div className="mb-0.5 flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium">{p.label}</span>
              <span className="font-mono text-[10.5px] text-text-faint">até {brl(maxPilar)}</span>
            </div>
            <p className="mb-2 text-[11px] text-text-muted">{p.pergunta}</p>
            <div className="flex flex-wrap gap-1.5">
              {(["nenhum", "parcial", "completo"] as GrauPilar[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => set(p.chave, { grau: g })}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                    r.grau === g ? "border-primary-fill bg-primary-soft text-primary-deep" : "border-border text-text-muted"
                  }`}
                >
                  {LABEL_GRAU[g]}
                </button>
              ))}
              <input
                type="text"
                value={r.obs}
                onChange={(e) => set(p.chave, { obs: e.target.value })}
                placeholder="observação (opcional)"
                className="input ml-1 min-w-[140px] flex-1 text-[11px]"
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
