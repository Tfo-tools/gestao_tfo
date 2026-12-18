"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  COMPORTAMENTOS,
  DIRECIONADORES,
  partesEvento,
  type Comportamento,
  type Direcionador,
  type EventoPlano,
  type Faixa,
  type ParametrosRegra,
  type PessoaRegra,
} from "@/lib/plano-mestre";
import type { RegraComDetalhes } from "@/lib/plano-mestre-dados";
import { sugestaoDaConta } from "@/lib/plano-contas-comportamento";
import { excluirRegra, salvarRegra, type RegraEntrada } from "../actions";
import { CampoNumero, CampoPct } from "../campos";
import { brl, brl as brlReal, pct } from "../formato";

export type Conta = { id: string; codigo: string; conta: string; descricao: string | null; tipo: string };

const GRUPOS = [
  { value: "estrutura", label: "Estrutura (entra em todo plano)" },
  { value: "evolucao", label: "Evolução (entra quando o plano liga)" },
] as const;

const usd = (v: number) => `US$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function resumoRegra(r: RegraComDetalhes): string {
  const p = r.parametros;
  const base = DIRECIONADORES.find((d) => d.value === p.base)?.label.toLowerCase() ?? "";
  const brl = (v: number) => (p.moeda === "usd" ? usd(v) : brlReal(v));
  const conv = p.moeda === "usd" ? " (em dólar: câmbio do Focus + spread do cartão + IOF)" : "";
  switch (r.comportamento) {
    case "fixo":
      return `${brl(p.valor ?? 0)}/mês${conv}`;
    case "escala": {
      const f = (p.faixas ?? []).map((x) => `até ${fmtBase(p.base, x.ate)}: ${brl(x.valor)}`).join(" · ");
      const d = p.depois ? ` · depois +${brl(p.depois.incremento)} a cada ${fmtBase(p.base, p.depois.largura)}${p.depois.fator > 1 ? ` (degrau ${p.depois.fator}× mais largo)` : ""}` : "";
      return `Por ${base}: ${f}${d}`;
    }
    case "percentual":
      return `${pct(p.percentual ?? 0, 1)} da ${base}`;
    case "unitario":
      return `${brl(p.valor ?? 0)} por unidade de ${base}${conv}`;
    case "capacidade":
      return `1 pessoa a cada ${p.capacidade ?? 0} de ${base} × ${brl(p.custo_por_pessoa ?? 0)}${p.franquia ? `, acima de ${p.franquia} já atendidos sem contratar` : ""}${p.custo_meia_pessoa ? `, até meia pessoa: ${brl(p.custo_meia_pessoa)}` : ""}${p.minimo ? ` (mínimo ${p.minimo})` : ""}`;
    case "piso_percentual": {
      const bf = DIRECIONADORES.find((d) => d.value === p.base_faixas)?.label.toLowerCase() ?? "";
      const f = (p.faixas ?? []).map((x) => `até ${fmtBase(p.base_faixas, x.ate)}: ${brl(x.valor)}`).join(" · ");
      return p.excedente
        ? `Variável: o que ${pct(p.percentual ?? 0, 1)} da ${base} passar do fixo (fixo por ${bf}: ${f}, lançado na outra conta)`
        : `Fixo por ${bf} (${f}); passa a crescer quando ${pct(p.percentual ?? 0, 1)} da ${base} ultrapassa o fixo`;
    }
    case "percentual_faixas":
      return `Por ${base}: ${(p.faixas_pct ?? []).map((x) => `até ${fmtBase(p.base, x.ate)}: ${pct(x.pct, 1)}`).join(" · ")}`;
    case "cronograma":
      return `${(p.valores ?? []).length} mês(es) a partir de ${p.mes_inicio?.slice(0, 7) ?? "?"}${p.repetir_ultimo ? ", repete o último" : ""}`;
    case "pessoas":
      return (p.pessoas ?? [])
        .map((pe) => `${pe.nome}: ${(pe.valores ?? []).map((v) => `${brl(v.valor)} de ${v.a_partir}`).join(", ")}`)
        .join(" · ");
    case "anual_provisionado":
      return `Provisão anual ÷ 12: ${Object.entries(p.anuais ?? {})
        .sort()
        .map(([a, v]) => `${a}: ${brl(v)}`)
        .join(" · ")}${p.repetir_ultimo ? " (repete o último ano)" : ""}`;
    case "manual":
      return `${Object.values(p.mensal ?? {}).filter((v) => v).length} mês(es) lançados à mão`;
    case "fator_r":
      return `Mínimo para folha = ${pct(p.alvo ?? 0.28)} da receita (12 meses)${p.piso ? `, piso ${brl(p.piso)}` : ""}${p.teto ? `, teto ${brl(p.teto)}` : ""}`;
    case "eventos": {
      const evs = p.eventos ?? [];
      if (!evs.length) return "Nenhum evento planejado";
      return evs.map((e) => `${e.nome || "evento"} (${e.data || "?"}): ${brlReal(partesEvento(e).total)}`).join(" · ") + " — provisionado em 12 partes no ano";
    }
  }
}

function fmtBase(base: Direcionador | undefined, v: number): string {
  const un = DIRECIONADORES.find((d) => d.value === base)?.unidade;
  if (un === "R$") return brl(v);
  return `${v.toLocaleString("pt-BR")}${un === "h" ? " h" : ""}`;
}

function regraVazia(conta?: string | null, comportamento: Comportamento = "fixo"): RegraEntrada {
  return {
    plano_contas_id: conta ?? null,
    nome: "",
    grupo: "estrutura",
    comportamento,
    parametros: padraoParametros(comportamento),
    data_inicio: null,
    data_fim: null,
    reajuste_anual_pct: 0,
    origem: "atual",
    como_cobram: null,
    observacoes: null,
    justificativa: null,
    e_folha: false,
    ativo: true,
    ordem: 500,
  };
}

export function FormRegra({
  regra,
  contas,
  onFechar,
  contaInicial,
  comportamentoInicial,
  cartoes = [],
}: {
  regra?: RegraComDetalhes;
  contas: Conta[];
  onFechar: () => void;
  contaInicial?: string | null;
  comportamentoInicial?: Comportamento;
  /** Cartões com spread medido nas compras em dólar. */
  cartoes?: { id: string; nome: string; spread: number }[];
}) {
  const router = useRouter();
  const [f, setF] = useState<RegraEntrada>(() =>
    regra
      ? {
          id: regra.id,
          plano_contas_id: regra.plano_contas_id,
          nome: regra.nome,
          grupo: regra.grupo,
          comportamento: regra.comportamento,
          parametros: structuredClone(regra.parametros),
          data_inicio: regra.data_inicio,
          data_fim: regra.data_fim,
          reajuste_anual_pct: regra.reajuste_anual_pct,
          origem: regra.origem,
          como_cobram: regra.como_cobram,
          observacoes: regra.observacoes,
          justificativa: regra.justificativa ?? null,
          e_folha: regra.e_folha,
          ativo: regra.ativo,
          ordem: regra.ordem,
        }
      : regraVazia(contaInicial, comportamentoInicial),
  );
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const p = f.parametros;
  const setP = (patch: Partial<ParametrosRegra>) => setF((x) => ({ ...x, parametros: { ...x.parametros, ...patch } }));
  const conta = contas.find((c) => c.id === f.plano_contas_id);
  const sugestao = conta ? sugestaoDaConta(conta.codigo) : null;

  const lancadaAMao =
    f.comportamento === "manual" || f.comportamento === "anual_provisionado" || f.comportamento === "percentual" || f.comportamento === "eventos";
  const aceitaDolar = ["fixo", "unitario", "escala"].includes(f.comportamento);
  const moeda = p.moeda === "usd" && aceitaDolar ? "US$" : "R$";

  function salvar() {
    if (lancadaAMao && !f.justificativa?.trim()) {
      setErro("Escreva a justificativa do valor.");
      return;
    }
    iniciar(async () => {
      const res = await salvarRegra(f);
      if (res.error) setErro(res.error);
      else {
        router.refresh();
        onFechar();
      }
    });
  }

  function excluir() {
    if (!f.id) return;
    iniciar(async () => {
      const res = await excluirRegra(f.id!);
      if (res.error) setErro(res.error);
      else {
        router.refresh();
        onFechar();
      }
    });
  }

  const precisaBase = ["escala", "percentual", "unitario", "capacidade"].includes(f.comportamento);

  return (
    <div className="mt-2 rounded-lg border border-primary-fill bg-bg p-4 text-[12.5px]">
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Nome da linha</span>
          <input className="input" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Conta do plano de contas</span>
          <select className="input" value={f.plano_contas_id ?? ""} onChange={(e) => setF({ ...f, plano_contas_id: e.target.value || null })}>
            <option value="">—</option>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.codigo} · {c.conta}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Como cresce</span>
          <select
            className="input"
            value={f.comportamento}
            onChange={(e) => {
              const c = e.target.value as Comportamento;
              setF({ ...f, comportamento: c, parametros: padraoParametros(c, sugestao?.base) });
            }}
          >
            {COMPORTAMENTOS.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-text-faint">{COMPORTAMENTOS.find((c) => c.value === f.comportamento)?.ajuda}</span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Grupo</span>
          <select className="input" value={f.grupo} onChange={(e) => setF({ ...f, grupo: e.target.value as RegraEntrada["grupo"] })}>
            {GRUPOS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          {sugestao && <span className="text-[11px] text-text-faint">Leitura desta conta: {sugestao.leitura}</span>}
        </label>
      </div>

      <div className="mt-4 rounded-lg border border-border bg-surface p-3">
        {precisaBase && (
          <label className="mb-3 flex items-center gap-2">
            Cresce com
            <select className="input !py-1.5 w-72" value={p.base ?? "receita"} onChange={(e) => setP({ base: e.target.value as Direcionador })}>
              {DIRECIONADORES.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
        )}

        {(f.comportamento === "fixo" || f.comportamento === "unitario") && (
          <label className="flex items-center gap-2">
            {f.comportamento === "fixo" ? "Valor mensal" : "Valor por unidade"}
            <CampoNumero valor={p.valor ?? 0} onChange={(v) => setP({ valor: v })} prefixo={moeda} largura="w-28" />
          </label>
        )}

        {f.comportamento === "percentual" && (
          <label className="flex items-center gap-2">
            Percentual
            <CampoPct valor={p.percentual ?? 0} onChange={(v) => setP({ percentual: v })} />
          </label>
        )}

        {f.comportamento === "capacidade" && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              Cada pessoa dá conta de
              <CampoNumero valor={p.capacidade ?? 1} onChange={(v) => setP({ capacidade: v })} largura="w-20" />
            </label>
            <label className="flex items-center gap-2">
              Custo mensal por pessoa
              <CampoNumero valor={p.custo_por_pessoa ?? 0} onChange={(v) => setP({ custo_por_pessoa: v })} prefixo="R$" largura="w-28" />
            </label>
            <label className="flex items-center gap-2">
              Mínimo de pessoas
              <CampoNumero valor={p.minimo ?? 0} onChange={(v) => setP({ minimo: v })} largura="w-14" />
            </label>
            <label className="flex items-center gap-2">
              Já atendido sem contratar
              <CampoNumero valor={p.franquia ?? 0} onChange={(v) => setP({ franquia: v })} largura="w-16" />
            </label>
            <label className="flex items-center gap-2">
              Custo até meia pessoa (0 = pessoa inteira)
              <CampoNumero valor={p.custo_meia_pessoa ?? 0} onChange={(v) => setP({ custo_meia_pessoa: v || undefined })} prefixo="R$" largura="w-24" />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.equipe === "vendas"} onChange={(e) => setP({ equipe: e.target.checked ? "vendas" : undefined })} />
              conta como equipe de vendas
            </label>
          </div>
        )}

        {f.comportamento === "piso_percentual" && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2">
              Degraus do fixo por
              <select className="input !py-1.5 w-72" value={p.base_faixas ?? "receita_12m"} onChange={(e) => setP({ base_faixas: e.target.value as Direcionador })}>
                {DIRECIONADORES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <EditorEscala p={{ ...p, base: p.base_faixas }} setP={setP} />
            <label className="flex items-center gap-2">
              Alvo sobre a receita (só conta quando passa do fixo)
              <CampoPct valor={p.percentual ?? 0} onChange={(v) => setP({ percentual: v })} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!p.excedente} onChange={(e) => setP({ excedente: e.target.checked })} />
              Esta linha é só a parte variável (o fixo está lançado em outra conta)
            </label>
          </div>
        )}

        {f.comportamento === "percentual_faixas" && (
          <div className="flex flex-col gap-1.5">
            {(p.faixas_pct ?? []).map((x, i) => (
              <div key={i} className="flex items-center gap-2">
                até
                <CampoNumero
                  valor={x.ate}
                  onChange={(v) => setP({ faixas_pct: (p.faixas_pct ?? []).map((y, j) => (j === i ? { ...y, ate: v } : y)) })}
                  prefixo="R$"
                  largura="w-32"
                />
                aplica
                <CampoPct
                  valor={x.pct}
                  onChange={(v) => setP({ faixas_pct: (p.faixas_pct ?? []).map((y, j) => (j === i ? { ...y, pct: v } : y)) })}
                />
                <button className="text-xs text-danger" onClick={() => setP({ faixas_pct: (p.faixas_pct ?? []).filter((_, j) => j !== i) })}>
                  remover
                </button>
              </div>
            ))}
            <button
              className="self-start text-xs font-medium text-primary-deep"
              onClick={() => setP({ faixas_pct: [...(p.faixas_pct ?? []), { ate: 0, pct: 0 }] })}
            >
              + faixa
            </button>
          </div>
        )}

        {f.comportamento === "escala" && <EditorEscala p={p} setP={setP} moeda={moeda} />}

        {f.comportamento === "eventos" && <EditorEventos eventos={p.eventos ?? []} onChange={(eventos) => setP({ eventos })} />}

        {aceitaDolar && (
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border-soft pt-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.moeda === "usd"} onChange={(e) => setP({ moeda: e.target.checked ? "usd" : undefined })} />
              Valores em dólar (assinatura cobrada em US$)
            </label>
            {p.moeda === "usd" && (
              <label className="flex items-center gap-2">
                Cartão
                <select
                  className="input !py-1.5 w-64"
                  value={p.meio_pagamento_id ?? ""}
                  onChange={(e) => setP({ meio_pagamento_id: e.target.value || null })}
                >
                  <option value="">Média dos lançamentos em dólar</option>
                  {cartoes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome} (spread {pct(c.spread, 1)})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}

        {f.comportamento === "cronograma" && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2">
              A partir de
              <input
                type="month"
                className="input !py-1.5 w-[150px]"
                value={p.mes_inicio?.slice(0, 7) ?? ""}
                onChange={(e) => setP({ mes_inicio: e.target.value ? `${e.target.value}-01` : undefined })}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span>Valores mês a mês (separe por ponto e vírgula)</span>
              <input
                className="input"
                defaultValue={(p.valores ?? []).map((v) => String(v).replace(".", ",")).join("; ")}
                onChange={(e) =>
                  setP({
                    valores: e.target.value
                      .split(";")
                      .map((x) => Number(x.trim().replace(/\./g, "").replace(",", ".")))
                      .filter((x) => Number.isFinite(x)),
                  })
                }
              />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={!!p.repetir_ultimo} onChange={(e) => setP({ repetir_ultimo: e.target.checked })} />
              Depois do último mês, repetir o último valor
            </label>
          </div>
        )}

        {f.comportamento === "pessoas" && <EditorPessoas pessoas={p.pessoas ?? []} onChange={(pessoas) => setP({ pessoas })} />}

        {f.comportamento === "anual_provisionado" && (
          <EditorAnual anuais={p.anuais ?? {}} repetir={!!p.repetir_ultimo} onChange={(anuais, repetir) => setP({ anuais, repetir_ultimo: repetir })} />
        )}

        {f.comportamento === "manual" && <EditorMensal mensal={p.mensal ?? {}} onChange={(mensal) => setP({ mensal })} />}

        {f.comportamento === "fator_r" && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <label className="flex items-center gap-2">
              Folha mínima sobre a receita (12 meses)
              <CampoPct valor={p.alvo ?? 0.28} onChange={(v) => setP({ alvo: v })} />
            </label>
            <label className="flex items-center gap-2">
              Piso mensal
              <CampoNumero valor={p.piso ?? 0} onChange={(v) => setP({ piso: v })} prefixo="R$" largura="w-28" />
            </label>
            <label className="flex items-center gap-2">
              Teto mensal (0 = sem teto)
              <CampoNumero valor={p.teto ?? 0} onChange={(v) => setP({ teto: v || null })} prefixo="R$" largura="w-28" />
            </label>
          </div>
        )}
      </div>

      <div className="mt-4 grid grid-cols-4 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Começa em</span>
          <input
            type="month"
            className="input"
            value={f.data_inicio?.slice(0, 7) ?? ""}
            onChange={(e) => setF({ ...f, data_inicio: e.target.value ? `${e.target.value}-01` : null })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Termina em</span>
          <input
            type="month"
            className="input"
            value={f.data_fim?.slice(0, 7) ?? ""}
            onChange={(e) => setF({ ...f, data_fim: e.target.value ? fimDoMes(e.target.value) : null })}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Reajuste anual fixo (0 = IPCA do plano)</span>
          <CampoPct valor={f.reajuste_anual_pct} onChange={(v) => setF({ ...f, reajuste_anual_pct: v })} />
          <span className="flex items-center gap-1.5 text-[11px] text-text-muted">
            <input type="checkbox" checked={!!p.sem_reajuste} onChange={(e) => setP({ sem_reajuste: e.target.checked || undefined })} />
            valor travado (não reajusta)
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Origem do número</span>
          <select className="input" value={f.origem} onChange={(e) => setF({ ...f, origem: e.target.value as RegraEntrada["origem"] })}>
            <option value="atual">Dado atual (de vocês)</option>
            <option value="premissa">Premissa (estimativa)</option>
            <option value="lacuna">Lacuna (falta o número)</option>
          </select>
        </label>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Como é cobrado hoje</span>
          <textarea className="input" rows={2} value={f.como_cobram ?? ""} onChange={(e) => setF({ ...f, como_cobram: e.target.value || null })} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] text-text-muted">Observações</span>
          <textarea className="input" rows={2} value={f.observacoes ?? ""} onChange={(e) => setF({ ...f, observacoes: e.target.value || null })} />
        </label>
      </div>

      <label className="mt-3 flex flex-col gap-1">
        <span className="text-[11px] text-text-muted">
          Justificativa do valor{lancadaAMao ? " (obrigatória)" : ""}
        </span>
        <textarea
          className="input"
          rows={2}
          value={f.justificativa ?? ""}
          onChange={(e) => setF({ ...f, justificativa: e.target.value || null })}
          placeholder="De onde vem o número: orçamento recebido, evento confirmado, média do ano passado…"
        />
      </label>

      <div className="mt-3 flex items-center gap-5">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.e_folha} onChange={(e) => setF({ ...f, e_folha: e.target.checked })} />
          Conta como folha (Fator R)
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />
          Ativa
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={p.gatilho === "closer"} onChange={(e) => setP({ gatilho: e.target.checked ? "closer" : undefined })} />
          Só começa quando o closer é contratado
        </label>
        {erro && <span className="text-xs text-danger">{erro}</span>}
        <div className="ml-auto flex gap-2">
          {f.id && (
            <button onClick={excluir} disabled={pendente} className="rounded-lg border border-danger px-3 py-2 text-xs text-danger">
              Excluir
            </button>
          )}
          <button onClick={onFechar} className="rounded-lg border border-border px-3 py-2 text-xs">
            Cancelar
          </button>
          <button onClick={salvar} disabled={pendente} className="rounded-lg bg-wine-deep px-4 py-2 text-xs font-medium text-white">
            {pendente ? "Salvando…" : "Salvar regra"}
          </button>
        </div>
      </div>
    </div>
  );
}

function fimDoMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const ultimo = new Date(a, m, 0).getDate();
  return `${mes}-${String(ultimo).padStart(2, "0")}`;
}

function padraoParametros(c: Comportamento, base?: Direcionador): ParametrosRegra {
  switch (c) {
    case "fixo":
      return { valor: 0 };
    case "escala":
      return { base: base ?? "receita", faixas: [{ ate: 20000, valor: 0 }], depois: { largura: 20000, incremento: 0, fator: 1.5 } };
    case "percentual":
      return { base: base ?? "receita", percentual: 0 };
    case "unitario":
      return { base: base ?? "clientes_ativos", valor: 0 };
    case "capacidade":
      return { base: base ?? "clientes_novos", capacidade: 1, custo_por_pessoa: 0, minimo: 0 };
    case "cronograma":
      return { mes_inicio: undefined, valores: [] };
    case "fator_r":
      return { alvo: 0.28, piso: 0, teto: null };
    case "piso_percentual":
      return { base: "receita", percentual: 0.08, base_faixas: "receita_12m", faixas: [{ ate: 200000, valor: 5000 }] };
    case "percentual_faixas":
      return { base: base ?? "receita", faixas_pct: [{ ate: 50000, pct: 0 }] };
    case "pessoas":
      return { pessoas: [{ nome: "", valores: [{ a_partir: "2027-01", valor: 0 }] }] };
    case "anual_provisionado":
      return { anuais: { "2027": 0 }, repetir_ultimo: true };
    case "manual":
      return { mensal: {} };
    case "eventos":
      return { eventos: [] };
  }
}

const CAMPOS_EVENTO: { k: keyof EventoPlano; t: string }[] = [
  { k: "inscricao", t: "Inscrição / ingresso" },
  { k: "estande", t: "Estande" },
  { k: "patrocinio", t: "Patrocínio" },
  { k: "material", t: "Material e frete" },
  { k: "outros", t: "Outros" },
  { k: "passagem", t: "Passagem (2.3.7)" },
  { k: "hospedagem", t: "Hospedagem (2.3.8)" },
  { k: "alimentacao", t: "Alimentação (2.3.8)" },
];

/** Tabela de feiras: uma linha por evento; o total do ano é provisionado em 12 partes. */
function EditorEventos({ eventos, onChange }: { eventos: EventoPlano[]; onChange: (e: EventoPlano[]) => void }) {
  const set = (i: number, patch: Partial<EventoPlano>) => onChange(eventos.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const porAno = new Map<string, number>();
  for (const e of eventos) if (e.data) porAno.set(e.data.slice(0, 4), (porAno.get(e.data.slice(0, 4)) ?? 0) + partesEvento(e).total);
  return (
    <div className="overflow-x-auto">
      <table className="text-[12px]">
        <thead>
          <tr className="text-[10.5px] text-text-muted">
            <th className="pb-1 pr-2 text-left">Evento</th>
            <th className="pb-1 pr-2 text-left">Mês</th>
            {CAMPOS_EVENTO.map((c) => (
              <th key={c.k} className="pb-1 pr-2 text-right">
                {c.t}
              </th>
            ))}
            <th className="pb-1 pr-2 text-right">Total</th>
            <th className="pb-1 pr-2 text-left">Observação</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {eventos.map((e, i) => (
            <tr key={i} className="align-top">
              <td className="pr-2">
                <input className="input !py-1.5 w-40" value={e.nome} onChange={(ev) => set(i, { nome: ev.target.value })} placeholder="Ex.: Febratex" />
              </td>
              <td className="pr-2">
                <input type="month" className="input !py-1.5 w-[140px]" value={e.data} onChange={(ev) => set(i, { data: ev.target.value })} />
              </td>
              {CAMPOS_EVENTO.map((c) => (
                <td key={c.k} className="pr-2">
                  <CampoNumero valor={Number(e[c.k] ?? 0)} onChange={(v) => set(i, { [c.k]: v } as Partial<EventoPlano>)} largura="w-24" />
                </td>
              ))}
              <td className="whitespace-nowrap pr-2 pt-2 text-right font-medium tabular-nums">{brl(partesEvento(e).total)}</td>
              <td className="pr-2">
                <input className="input !py-1.5 w-48" value={e.obs ?? ""} onChange={(ev) => set(i, { obs: ev.target.value })} />
              </td>
              <td className="pt-2">
                <button className="text-xs text-danger" onClick={() => onChange(eventos.filter((_, j) => j !== i))}>
                  remover
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        className="mt-1 text-xs font-medium text-primary-deep"
        onClick={() => onChange([...eventos, { nome: "", data: "" }])}
      >
        + evento
      </button>
      {porAno.size > 0 && (
        <p className="mt-2 text-[11px] text-text-muted">
          Provisão:{" "}
          {[...porAno.entries()]
            .sort()
            .map(([a, v]) => `${a}: ${brl(v)} no ano = ${brl(v / 12)} por mês`)
            .join(" · ")}
          . O valor é provisionado em 12 partes no ano do evento; o gasto real é lançado no mês do evento.
        </p>
      )}
    </div>
  );
}

function EditorPessoas({ pessoas, onChange }: { pessoas: PessoaRegra[]; onChange: (p: PessoaRegra[]) => void }) {
  const set = (i: number, patch: Partial<PessoaRegra>) => onChange(pessoas.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  return (
    <div className="flex flex-col gap-3">
      {pessoas.map((pe, i) => (
        <div key={i} className="rounded-md border border-border-soft p-2">
          <div className="flex items-center gap-2">
            <input className="input !py-1.5 w-40" placeholder="Nome" value={pe.nome} onChange={(e) => set(i, { nome: e.target.value })} />
            <span className="text-[11px] text-text-muted">até</span>
            <input
              type="month"
              className="input !py-1.5 w-[150px]"
              value={pe.ate?.slice(0, 7) ?? ""}
              onChange={(e) => set(i, { ate: e.target.value || null })}
            />
            <button className="ml-auto text-xs text-danger" onClick={() => onChange(pessoas.filter((_, j) => j !== i))}>
              remover pessoa
            </button>
          </div>
          <div className="mt-2 flex flex-col gap-1.5">
            {pe.valores.map((v, k) => (
              <div key={k} className="flex items-center gap-2">
                a partir de
                <input
                  type="month"
                  className="input !py-1.5 w-[150px]"
                  value={v.a_partir}
                  onChange={(e) => set(i, { valores: pe.valores.map((y, j) => (j === k ? { ...y, a_partir: e.target.value } : y)) })}
                />
                <CampoNumero
                  valor={v.valor}
                  onChange={(n) => set(i, { valores: pe.valores.map((y, j) => (j === k ? { ...y, valor: n } : y)) })}
                  prefixo="R$"
                  largura="w-28"
                />
                <span className="text-[11px] text-text-muted">por mês</span>
                <button className="text-xs text-danger" onClick={() => set(i, { valores: pe.valores.filter((_, j) => j !== k) })}>
                  remover
                </button>
              </div>
            ))}
            <button
              className="self-start text-xs font-medium text-primary-deep"
              onClick={() => set(i, { valores: [...pe.valores, { a_partir: pe.valores[pe.valores.length - 1]?.a_partir ?? "2027-01", valor: 0 }] })}
            >
              + mudança de valor
            </button>
          </div>
        </div>
      ))}
      <button
        className="self-start text-xs font-medium text-primary-deep"
        onClick={() => onChange([...pessoas, { nome: "", valores: [{ a_partir: "2027-01", valor: 0 }] }])}
      >
        + pessoa
      </button>
    </div>
  );
}

function EditorAnual({
  anuais,
  repetir,
  onChange,
}: {
  anuais: Record<string, number>;
  repetir: boolean;
  onChange: (a: Record<string, number>, repetir: boolean) => void;
}) {
  const anos = Object.keys(anuais).sort();
  return (
    <div className="flex flex-col gap-1.5">
      {anos.map((a) => (
        <div key={a} className="flex items-center gap-2">
          <span className="w-12">{a}</span>
          <CampoNumero valor={anuais[a]} onChange={(v) => onChange({ ...anuais, [a]: v }, repetir)} prefixo="R$" largura="w-32" />
          <span className="text-[11px] text-text-muted">no ano = {brl((anuais[a] ?? 0) / 12)} por mês</span>
          <button
            className="text-xs text-danger"
            onClick={() => {
              const n = { ...anuais };
              delete n[a];
              onChange(n, repetir);
            }}
          >
            remover
          </button>
        </div>
      ))}
      <button
        className="self-start text-xs font-medium text-primary-deep"
        onClick={() => {
          const prox = anos.length ? String(Number(anos[anos.length - 1]) + 1) : "2027";
          onChange({ ...anuais, [prox]: anos.length ? anuais[anos[anos.length - 1]] : 0 }, repetir);
        }}
      >
        + ano
      </button>
      <label className="mt-1 flex items-center gap-2">
        <input type="checkbox" checked={repetir} onChange={(e) => onChange(anuais, e.target.checked)} />
        Nos anos seguintes, repetir o último valor
      </label>
    </div>
  );
}

function EditorMensal({ mensal, onChange }: { mensal: Record<string, number>; onChange: (m: Record<string, number>) => void }) {
  const [novo, setNovo] = useState("");
  const meses = Object.keys(mensal).sort();
  return (
    <div className="flex flex-col gap-1.5">
      {meses.map((m) => (
        <div key={m} className="flex items-center gap-2">
          <span className="w-20">{m}</span>
          <CampoNumero valor={mensal[m]} onChange={(v) => onChange({ ...mensal, [m]: v })} prefixo="R$" largura="w-28" />
          <button
            className="text-xs text-danger"
            onClick={() => {
              const n = { ...mensal };
              delete n[m];
              onChange(n);
            }}
          >
            remover
          </button>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <input type="month" className="input !py-1.5 w-[150px]" value={novo} onChange={(e) => setNovo(e.target.value)} />
        <button
          className="text-xs font-medium text-primary-deep"
          onClick={() => {
            if (novo && mensal[novo] == null) onChange({ ...mensal, [novo]: 0 });
            setNovo("");
          }}
        >
          + mês
        </button>
      </div>
    </div>
  );
}

function EditorEscala({ p, setP, moeda = "R$" }: { p: ParametrosRegra; setP: (patch: Partial<ParametrosRegra>) => void; moeda?: string }) {
  const faixas = p.faixas ?? [];
  const setFaixa = (i: number, patch: Partial<Faixa>) => setP({ faixas: faixas.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const depois = p.depois ?? { largura: 0, incremento: 0, fator: 1 };
  const prefixo = DIRECIONADORES.find((d) => d.value === p.base)?.unidade === "R$" ? "R$" : undefined;
  return (
    <div>
      <div className="mb-1 text-[11px] text-text-muted">Faixas de hoje (o valor vale até o limite indicado)</div>
      <div className="flex flex-col gap-1.5">
        {faixas.map((f, i) => (
          <div key={i} className="flex items-center gap-2">
            até
            <CampoNumero valor={f.ate} onChange={(v) => setFaixa(i, { ate: v })} prefixo={prefixo} largura="w-28" />
            custa
            <CampoNumero valor={f.valor} onChange={(v) => setFaixa(i, { valor: v })} prefixo={moeda} largura="w-24" />
            <button className="text-xs text-danger" onClick={() => setP({ faixas: faixas.filter((_, j) => j !== i) })}>
              remover
            </button>
          </div>
        ))}
        <button
          className="self-start text-xs font-medium text-primary-deep"
          onClick={() => {
            const u = faixas[faixas.length - 1];
            setP({ faixas: [...faixas, { ate: u ? u.ate * 2 : 10000, valor: u?.valor ?? 0 }] });
          }}
        >
          + faixa
        </button>
      </div>
      <div className="mt-3 mb-1 text-[11px] text-text-muted">Depois da última faixa, a linha continua crescendo assim:</div>
      <div className="flex flex-wrap items-center gap-2">
        a cada
        <CampoNumero valor={depois.largura} onChange={(v) => setP({ depois: { ...depois, largura: v } })} prefixo={prefixo} largura="w-28" />
        a mais, soma
        <CampoNumero valor={depois.incremento} onChange={(v) => setP({ depois: { ...depois, incremento: v } })} prefixo={moeda} largura="w-24" />
        e o próximo degrau fica
        <CampoNumero valor={depois.fator} onChange={(v) => setP({ depois: { ...depois, fator: v } })} largura="w-16" sufixo="× mais largo" />
      </div>
      <p className="mt-1 text-[11px] text-text-faint">
        Com 1,5×, cada degrau novo exige 50% mais receita (ou clientes) que o anterior: o custo cresce, mas cada vez mais devagar.
      </p>
    </div>
  );
}
