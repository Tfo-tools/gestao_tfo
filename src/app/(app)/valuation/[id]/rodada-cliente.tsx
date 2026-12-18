"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import {
  footballField,
  METODO_INFO,
  METODOS,
  METODOS_POR_ESTAGIO,
  ROTULO_USO_BRASIL,
  type EstagioValuation,
  type MetodoValuation,
  type Premissa,
  type UsoBrasil,
} from "@/lib/valuation";
import { calcularRfs, calcularScorecard } from "@/lib/valuation-metodos";
import { salvarMetodo } from "../actions";
import { MetodoBerkus, calcularBerkusPremissas, type BerkusEntradas } from "./metodo-berkus";
import { MetodoScorecard, medianaDoEstagio, type ScorecardUIEntradas } from "./metodo-scorecard";
import { MetodoRfs, type RfsUIEntradas } from "./metodo-rfs";
import { MetodoVcm, valorVcm, type ArrAno, type VcmUIEntradas } from "./metodo-vcm";

export type MetodoSalvo = {
  metodo: MetodoValuation;
  valor: number | null;
  peso: number;
  incluir: boolean;
  observacoes: string | null;
  entradas: Record<string, unknown>;
};

type EstadoMetodo = {
  valor: number | null;
  peso: number;
  incluir: boolean;
  obs: string;
  entradas: Record<string, unknown>;
};

const GUIADOS: MetodoValuation[] = ["berkus", "scorecard", "rfs"];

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

const COR_USO: Record<UsoBrasil, string> = {
  amplo: "bg-success-soft text-success",
  moderado: "bg-primary-soft text-primary-deep",
  pouco: "bg-warning-soft text-warning",
};

function normalizarEntradas(metodo: MetodoValuation, e: Record<string, unknown>): Record<string, unknown> {
  if (metodo === "berkus") return { pilares: (e.pilares as BerkusEntradas["pilares"]) ?? {} };
  if (metodo === "scorecard") return { scores: (e.scores as ScorecardUIEntradas["scores"]) ?? {} };
  if (metodo === "rfs") return { niveis: (e.niveis as RfsUIEntradas["niveis"]) ?? {} };
  return e;
}

function calcularGuiado(
  metodo: MetodoValuation,
  entradas: Record<string, unknown>,
  premissas: Premissa[],
  estagio: EstagioValuation,
): number | null {
  if (metodo === "berkus") return calcularBerkusPremissas(entradas as BerkusEntradas, premissas);
  if (metodo === "scorecard") {
    const mediana = medianaDoEstagio(premissas, estagio);
    return calcularScorecard({ mediana, scores: (entradas as ScorecardUIEntradas).scores ?? {} }, premissas).valor;
  }
  if (metodo === "rfs") {
    const base = medianaDoEstagio(premissas, estagio);
    return calcularRfs({ base, niveis: (entradas as RfsUIEntradas).niveis ?? {} }, premissas).valor;
  }
  return null;
}

/** Cartão lateral: o que é o método, para que serve e onde se usa. */
function Explicacao({ metodo }: { metodo: MetodoValuation }) {
  const info = METODO_INFO[metodo];
  return (
    <aside className="rounded-xl border border-border bg-bg p-4">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-faint">O que é este método</div>
      <p className="mb-3 text-[12px] leading-relaxed text-text-muted">{info.descricao}</p>
      <div className="mb-3">
        <span className={`inline-block rounded-full px-2 py-0.5 text-[10.5px] font-medium ${COR_USO[info.usoBrasil]}`}>
          {ROTULO_USO_BRASIL[info.usoBrasil]}
        </span>
        <p className="mt-1 text-[10.5px] leading-snug text-text-faint">{info.usoBrasilNota} (leitura geral de mercado)</p>
      </div>
      <dl className="flex flex-col gap-2 text-[11.5px]">
        <div>
          <dt className="text-text-faint">Fase indicada</dt>
          <dd className="font-medium">{info.fase}</dd>
        </div>
        <div>
          <dt className="text-text-faint">Perfil de investidor</dt>
          <dd className="font-medium">{info.perfilInvestidor}</dd>
        </div>
        <div>
          <dt className="text-text-faint">Para quem</dt>
          <dd className="font-medium">{info.maturidade}</dd>
        </div>
      </dl>
    </aside>
  );
}

export function RodadaCliente({
  rodadaId,
  estagio,
  metodosSalvos,
  premissas,
  arrPorAno,
  anoReferencia,
}: {
  rodadaId: string;
  estagio: EstagioValuation;
  metodosSalvos: MetodoSalvo[];
  premissas: Premissa[];
  arrPorAno: ArrAno[];
  anoReferencia: number;
}) {
  const metodosDoEstagio = useMemo(() => METODOS_POR_ESTAGIO[estagio] ?? [], [estagio]);
  const salvosMap = useMemo(() => new Map(metodosSalvos.map((m) => [m.metodo, m])), [metodosSalvos]);

  // Lista de métodos selecionáveis: os do estágio + VCM (projeção p/ investidor) + quaisquer já salvos.
  const selecionaveis = useMemo(() => {
    const list: MetodoValuation[] = metodosDoEstagio.map((m) => m.metodo);
    if (!list.includes("vcm")) list.push("vcm");
    for (const s of metodosSalvos) if (!list.includes(s.metodo)) list.push(s.metodo);
    return list;
  }, [metodosDoEstagio, metodosSalvos]);

  const papelDe = (metodo: MetodoValuation) =>
    (metodosDoEstagio.find((m) => m.metodo === metodo)?.papel as string) ?? (metodo === "vcm" ? "projeção" : "fora do estágio");

  const [estado, setEstado] = useState<Record<string, EstadoMetodo>>(() => {
    const o: Record<string, EstadoMetodo> = {};
    const iniciar = (metodo: MetodoValuation) => {
      const s = salvosMap.get(metodo);
      const entradas = normalizarEntradas(metodo, (s?.entradas as Record<string, unknown>) ?? {});
      let valorCalc: number | null = s?.valor ?? null;
      if (GUIADOS.includes(metodo)) valorCalc = calcularGuiado(metodo, entradas, premissas, estagio);
      else if (metodo === "vcm") valorCalc = valorVcm(entradas as VcmUIEntradas, premissas, estagio, arrPorAno, anoReferencia);
      o[metodo] = {
        valor: s?.valor ?? valorCalc,
        peso: s?.peso ?? 1,
        incluir: s?.incluir ?? false,
        obs: s?.observacoes ?? "",
        entradas,
      };
    };
    for (const m of selecionaveis) iniciar(m);
    return o;
  });

  const [metodoAtivo, setMetodoAtivo] = useState<MetodoValuation>(selecionaveis[0] ?? "berkus");
  const [pendente, startTransition] = useTransition();
  const [salvando, setSalvando] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<string | null>(null);

  const ff = useMemo(
    () => footballField(Object.values(estado).map((e) => ({ valor: e.valor, peso: e.peso, incluir: e.incluir }))),
    [estado],
  );

  function mudar(metodo: MetodoValuation, patch: Partial<EstadoMetodo>) {
    setEstado((e) => ({ ...e, [metodo]: { ...e[metodo], ...patch } }));
    setSalvo(null);
  }
  function mudarCalculo(metodo: MetodoValuation, entradas: Record<string, unknown>, valor: number | null) {
    setEstado((e) => ({ ...e, [metodo]: { ...e[metodo], entradas, valor } }));
    setSalvo(null);
  }

  function salvar(metodo: MetodoValuation) {
    const est = estado[metodo];
    setSalvando(metodo);
    startTransition(async () => {
      const r = await salvarMetodo({
        rodadaId,
        metodo,
        valor: est.valor,
        peso: est.peso,
        incluir: est.incluir,
        observacoes: est.obs.trim() || null,
        entradas: est.entradas,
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

  const e = estado[metodoAtivo];
  const guiado = GUIADOS.includes(metodoAtivo);

  return (
    <div className="flex flex-col gap-5">
      {/* Football Field consolidado */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-[14px] font-semibold">Faixa consolidada (Football Field)</h2>
          <Link
            href={`/valuation/${rodadaId}/pdf`}
            className="rounded-lg border border-border px-3 py-1.5 text-[12px] font-medium text-primary-deep"
          >
            Baixar PDF
          </Link>
        </div>
        <p className="mb-3 text-[11.5px] text-text-muted">
          Esta é a faixa a apresentar. Ela se forma com os métodos que você marcar &quot;incluir&quot; abaixo — escolha um
          método, entenda e preencha. Salve antes de baixar o PDF.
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
            Nenhum método incluído ainda. Escolha um método abaixo, preencha e marque &quot;incluir na faixa&quot;.
          </p>
        )}
      </div>

      {/* Passo 1 — escolher o método */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-text-faint">1 · Escolha um método</div>
        <p className="mb-3 text-[11.5px] text-text-muted">
          Os recomendados para o estágio desta rodada. Clique para ver o que é cada um e preencher.
        </p>
        <div className="flex flex-wrap gap-2">
          {selecionaveis.map((m) => {
            const st = estado[m];
            const ativo = m === metodoAtivo;
            const marca = st?.incluir ? "bg-success" : st?.valor != null ? "bg-primary" : "bg-border";
            return (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMetodoAtivo(m);
                  setSalvo(null);
                }}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-medium transition ${
                  ativo
                    ? "border-primary bg-primary-soft text-primary-deep"
                    : "border-border text-text-muted hover:border-primary/40"
                }`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${marca}`} />
                {METODOS[m].rotulo}
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[10.5px] text-text-faint">
          ● verde = incluído na faixa · ● azul = preenchido, fora da faixa · ● cinza = ainda não preenchido
        </p>
      </div>

      {/* Passo 2 — preencher o método escolhido, com a explicação ao lado */}
      {e && (
        <div className="rounded-xl border border-border bg-surface p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-text-faint">2 · Preencher</span>
            <span className="text-[14px] font-semibold">{METODOS[metodoAtivo].rotulo}</span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                papelDe(metodoAtivo) === "principal" ? "bg-primary-soft text-primary-deep" : "bg-bg text-text-muted"
              }`}
            >
              {papelDe(metodoAtivo)}
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-[1fr_280px]">
            {/* Preenchimento */}
            <div>
              {metodoAtivo === "berkus" && (
                <MetodoBerkus
                  premissas={premissas}
                  entradas={e.entradas as BerkusEntradas}
                  onChange={(entradas, valor) => mudarCalculo("berkus", entradas, valor)}
                />
              )}
              {metodoAtivo === "scorecard" && (
                <MetodoScorecard
                  premissas={premissas}
                  estagio={estagio}
                  entradas={e.entradas as ScorecardUIEntradas}
                  onChange={(entradas, valor) => mudarCalculo("scorecard", entradas, valor)}
                />
              )}
              {metodoAtivo === "rfs" && (
                <MetodoRfs
                  premissas={premissas}
                  estagio={estagio}
                  entradas={e.entradas as RfsUIEntradas}
                  onChange={(entradas, valor) => mudarCalculo("rfs", entradas, valor)}
                />
              )}
              {metodoAtivo === "vcm" && (
                <MetodoVcm
                  premissas={premissas}
                  estagio={estagio}
                  arrPorAno={arrPorAno}
                  anoReferencia={anoReferencia}
                  entradas={e.entradas as VcmUIEntradas}
                  onChange={(entradas, valor) => mudarCalculo("vcm", entradas, valor)}
                />
              )}
              {!guiado && metodoAtivo !== "vcm" && (
                <div className="rounded-lg bg-bg p-3">
                  <p className="mb-2 text-[11.5px] text-text-muted">
                    Este método ainda não tem assistente guiado. Informe o pré-money direto, com uma observação de como chegou
                    nele.
                  </p>
                  <label className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text-faint">Pré-money (R$)</span>
                    <input
                      type="number"
                      step="1000"
                      min="0"
                      value={e.valor ?? ""}
                      onChange={(ev) => mudar(metodoAtivo, { valor: ev.target.value === "" ? null : Number(ev.target.value) })}
                      className="input w-[180px]"
                      placeholder="—"
                    />
                  </label>
                </div>
              )}

              {/* Controles comuns */}
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-border-soft pt-3">
                <div className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-text-faint">
                    Pré-money {guiado || metodoAtivo === "vcm" ? "calculado" : ""}
                  </span>
                  <span className="font-mono text-[15px] font-semibold text-primary-deep">{brl(e.valor)}</span>
                </div>
                <label className="flex items-center gap-1.5 text-[12px] text-text-muted">
                  <input
                    type="checkbox"
                    checked={e.incluir}
                    onChange={(ev) => mudar(metodoAtivo, { incluir: ev.target.checked })}
                  />
                  incluir na faixa
                </label>
                <label className="flex flex-col gap-0.5">
                  <span className="text-[10px] text-text-faint">Peso</span>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    value={e.peso}
                    onChange={(ev) => mudar(metodoAtivo, { peso: ev.target.value === "" ? 0 : Number(ev.target.value) })}
                    className="input w-[80px]"
                  />
                </label>
                <label className="flex min-w-[160px] flex-1 flex-col gap-0.5">
                  <span className="text-[10px] text-text-faint">Observação</span>
                  <input
                    type="text"
                    value={e.obs}
                    onChange={(ev) => mudar(metodoAtivo, { obs: ev.target.value })}
                    className="input w-full"
                    placeholder="o que embasa este valor"
                  />
                </label>
                <button
                  type="button"
                  disabled={pendente && salvando === metodoAtivo}
                  onClick={() => salvar(metodoAtivo)}
                  className="rounded-lg bg-primary px-3.5 py-2 text-[12px] font-medium text-white disabled:opacity-60"
                >
                  {salvando === metodoAtivo ? "Salvando…" : salvo === metodoAtivo ? "Salvo ✓" : "Salvar"}
                </button>
              </div>
            </div>

            {/* Explicação ao lado */}
            <Explicacao metodo={metodoAtivo} />
          </div>
        </div>
      )}

      {/* Premissas de mercado */}
      <div className="rounded-xl border border-border bg-surface p-5">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-heading text-[14px] font-semibold">Premissas de mercado</h2>
          <Link href="/valuation/premissas" className="text-[12px] font-medium text-primary-deep">
            validar / editar →
          </Link>
        </div>
        <p className="mb-3 text-[11.5px] text-text-muted">
          Benchmarks que alimentam os métodos, com fonte e data. Os marcados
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
                    {!p.validado ? (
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
