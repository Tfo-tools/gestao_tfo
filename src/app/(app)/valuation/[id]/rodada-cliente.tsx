"use client";

import { useMemo, useState, useTransition } from "react";
import {
  footballField,
  METODOS,
  METODOS_POR_ESTAGIO,
  type EstagioValuation,
  type MetodoValuation,
  type Premissa,
} from "@/lib/valuation";
import { salvarMetodo } from "../actions";

export type MetodoSalvo = {
  metodo: MetodoValuation;
  valor: number | null;
  peso: number;
  incluir: boolean;
  observacoes: string | null;
  entradas: Record<string, unknown>;
};

type EstadoMetodo = { valor: number | null; peso: number; incluir: boolean; obs: string };

function brl(v: number | null) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}

function valorPremissa(p: Premissa) {
  if (p.unidade === "brl") return brl(p.valor);
  if (p.unidade === "pct") return `${(p.valor * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  if (p.unidade === "mult") return `${p.valor.toLocaleString("pt-BR")}×`;
  return p.valor.toLocaleString("pt-BR");
}

const ROTULO_GRUPO: Record<string, string> = {
  mediana_pre_money: "Mediana de pré-money (por estágio)",
  multiplo_saida: "Múltiplos de saída do setor",
  taxa_retorno_alvo: "Taxa de retorno-alvo (por estágio)",
  escala_berkus: "Escala do Método Berkus",
  escala_scorecard: "Pesos do Scorecard",
  escala_rfs: "Ajustes do Risk Factor Summation",
};

export function RodadaCliente({
  rodadaId,
  estagio,
  metodosSalvos,
  premissas,
}: {
  rodadaId: string;
  estagio: EstagioValuation;
  metodosSalvos: MetodoSalvo[];
  premissas: Premissa[];
}) {
  const metodosDoEstagio = METODOS_POR_ESTAGIO[estagio] ?? [];
  const salvosMap = useMemo(() => new Map(metodosSalvos.map((m) => [m.metodo, m])), [metodosSalvos]);

  const [estado, setEstado] = useState<Record<string, EstadoMetodo>>(() => {
    const o: Record<string, EstadoMetodo> = {};
    for (const { metodo } of metodosDoEstagio) {
      const s = salvosMap.get(metodo);
      o[metodo] = { valor: s?.valor ?? null, peso: s?.peso ?? 1, incluir: s?.incluir ?? true, obs: s?.observacoes ?? "" };
    }
    for (const s of metodosSalvos) {
      if (!o[s.metodo]) o[s.metodo] = { valor: s.valor, peso: s.peso, incluir: s.incluir, obs: s.observacoes ?? "" };
    }
    return o;
  });

  const [pendente, startTransition] = useTransition();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  const ff = useMemo(
    () => footballField(Object.values(estado).map((e) => ({ valor: e.valor, peso: e.peso, incluir: e.incluir }))),
    [estado],
  );

  // Métodos exibidos: os do estágio, mais qualquer outro já salvo (ex.: estágio mudou depois).
  const chavesExtra = metodosSalvos.map((m) => m.metodo).filter((m) => !metodosDoEstagio.some((x) => x.metodo === m));
  const linhas: { metodo: MetodoValuation; papel: string }[] = [
    ...metodosDoEstagio.map((m) => ({ metodo: m.metodo, papel: m.papel as string })),
    ...chavesExtra.map((m) => ({ metodo: m, papel: "fora do estágio" })),
  ];

  function mudar(metodo: MetodoValuation, patch: Partial<EstadoMetodo>) {
    setEstado((e) => ({ ...e, [metodo]: { ...e[metodo], ...patch } }));
    setSalvo(null);
  }

  function salvar(metodo: MetodoValuation) {
    const e = estado[metodo];
    setSalvando(metodo);
    startTransition(async () => {
      const r = await salvarMetodo({
        rodadaId,
        metodo,
        valor: e.valor,
        peso: e.peso,
        incluir: e.incluir,
        observacoes: e.obs.trim() || null,
      });
      setSalvando(null);
      if (!r.error) setSalvo(metodo);
    });
  }

  const premissasPorGrupo = useMemo(() => {
    const m = new Map<string, Premissa[]>();
    for (const p of premissas) {
      const l = m.get(p.grupo) ?? [];
      l.push(p);
      m.set(p.grupo, l);
    }
    return m;
  }, [premissas]);

  return (
    <div className="flex flex-col gap-5">
      {/* Football Field consolidado */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-1 font-heading text-[14px] font-semibold">Faixa consolidada (Football Field)</h2>
        <p className="mb-3 text-[11.5px] text-text-muted">
          Triangulação dos métodos incluídos: a faixa vai do menor ao maior pré-money; o valor síntese é a média ponderada
          pelos pesos. É a faixa de negociação a apresentar.
        </p>
        {ff ? (
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <div className="text-[10.5px] text-text-faint">Valor síntese (ponderado)</div>
              <div className="font-mono text-[22px] font-bold text-primary-deep">{brl(ff.sintetico)}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-text-faint">Faixa</div>
              <div className="font-mono text-[15px]">
                {brl(ff.min)} <span className="text-text-faint">–</span> {brl(ff.max)}
              </div>
            </div>
            <div className="text-[11px] text-text-faint">{ff.n} método(s) incluído(s)</div>
          </div>
        ) : (
          <p className="text-[12.5px] text-text-faint">
            Nenhum método com valor ainda. Preencha o pré-money de ao menos um método abaixo.
          </p>
        )}
      </div>

      {/* Métodos do estágio */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-3">
          <h2 className="font-heading text-[14px] font-semibold">Métodos do estágio</h2>
          <p className="mt-0.5 text-[11.5px] text-text-muted">
            Por enquanto, informe o pré-money de cada método. Os calculadores guiados (questionário Berkus, scores do
            Scorecard, riscos do RFS, VCM lendo o ARR do plano) entram sobre estas linhas na sequência.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          {linhas.map(({ metodo, papel }) => {
            const meta = METODOS[metodo];
            const e = estado[metodo];
            if (!e) return null;
            return (
              <div key={metodo} className="rounded-lg border border-border-soft p-4">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-semibold">{meta.rotulo}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      papel === "principal" ? "bg-primary-soft text-primary-deep" : "bg-bg text-text-muted"
                    }`}
                  >
                    {papel}
                  </span>
                  <span className="text-[10.5px] text-text-faint">{meta.fonte}</span>
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
                    <input
                      type="checkbox"
                      checked={e.incluir}
                      onChange={(ev) => mudar(metodo, { incluir: ev.target.checked })}
                    />
                    incluir na faixa
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text-faint">Pré-money (R$)</span>
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      value={e.valor ?? ""}
                      onChange={(ev) => mudar(metodo, { valor: ev.target.value === "" ? null : Number(ev.target.value) })}
                      className="input w-[160px]"
                      placeholder="—"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text-faint">Peso</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={e.peso}
                      onChange={(ev) => mudar(metodo, { peso: ev.target.value === "" ? 0 : Number(ev.target.value) })}
                      className="input w-[80px]"
                    />
                  </label>
                  <label className="flex min-w-[160px] flex-1 flex-col gap-0.5">
                    <span className="text-[10px] text-text-faint">Observação</span>
                    <input
                      type="text"
                      value={e.obs}
                      onChange={(ev) => mudar(metodo, { obs: ev.target.value })}
                      className="input w-full"
                      placeholder="o que embasa este valor"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={pendente && salvando === metodo}
                    onClick={() => salvar(metodo)}
                    className="rounded-lg border border-border px-3 py-2 text-[12px] font-medium text-primary-deep disabled:opacity-60"
                  >
                    {salvando === metodo ? "Salvando…" : salvo === metodo ? "Salvo ✓" : "Salvar"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Premissas de mercado (leitura por enquanto) */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <h2 className="mb-1 font-heading text-[14px] font-semibold">Premissas de mercado</h2>
        <p className="mb-3 text-[11.5px] text-text-muted">
          Benchmarks que alimentam os métodos, com fonte e data. A edição na tela entra na próxima etapa; os marcados
          <span className="font-semibold"> [a validar] </span> precisam da sua confirmação com fonte BR.
        </p>
        <div className="flex flex-col gap-4">
          {[...premissasPorGrupo.entries()].map(([grupo, itens]) => (
            <div key={grupo}>
              <div className="mb-1 text-[11.5px] font-semibold">{ROTULO_GRUPO[grupo] ?? grupo}</div>
              <div className="flex flex-col gap-1">
                {itens.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-baseline gap-x-2 text-[11.5px]">
                    <span className="text-text-muted">
                      {p.estagio !== "todos" ? `${p.estagio} · ` : ""}
                      {p.chave}
                    </span>
                    <span className="font-mono font-semibold">{valorPremissa(p)}</span>
                    {p.fonte && <span className="text-text-faint">· {p.fonte}</span>}
                    {p.observacoes?.includes("[a validar]") || p.observacoes?.includes("[A VALIDAR") ? (
                      <span className="rounded bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning">a validar</span>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
