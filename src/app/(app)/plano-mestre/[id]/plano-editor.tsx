"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  horasDoPorte,
  LINHAS_DRE,
  linhaDreDoCodigo,
  rotuloMes,
  simularPlano,
  type Fase,
  type MesPlano,
  type Porte,
  type Premissas,
  type Regra,
} from "@/lib/plano-mestre";
import { salvarPremissas } from "../actions";
import { CampoMes, CampoNumero, CampoPct, EtiquetaOrigem, Secao } from "../campos";
import { brl, num, pct } from "../formato";

type Props = { id: string; nomeInicial: string; isBase: boolean; premissasIniciais: Premissas; regras: Regra[] };

export function PlanoEditor({ id, nomeInicial, isBase, premissasIniciais, regras }: Props) {
  const [nome, setNome] = useState(nomeInicial);
  const [p, setP] = useState<Premissas>(premissasIniciais);
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const [visao, setVisao] = useState<"ano" | "mes">("ano");
  const [detalhar, setDetalhar] = useState(false);

  const r = useMemo(() => simularPlano(p, regras), [p, regras]);

  function mudar(fn: (rascunho: Premissas) => void) {
    setP((atual) => {
      const novo = structuredClone(atual);
      fn(novo);
      return novo;
    });
    setSujo(true);
    setMsg(null);
  }

  function salvar() {
    iniciar(async () => {
      const res = await salvarPremissas(id, p, nome);
      setMsg(res.error ?? "Plano salvo.");
      if (!res.error) setSujo(false);
    });
  }

  const portesIds = p.portes.map((po) => po.id);

  return (
    <div className="max-w-[1180px]">
      <div className="mb-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <input
            className="w-[420px] rounded-lg border border-transparent bg-transparent px-2 py-1 font-heading text-[22px] font-semibold hover:border-border focus:border-primary-fill focus:outline-none"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setSujo(true);
            }}
          />
          {isBase && <span className="rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold text-cream-deep">BASE</span>}
        </div>
        <div className="flex items-center gap-3">
          {msg && <span className="text-xs text-text-muted">{msg}</span>}
          {sujo && !msg && <span className="text-xs text-cream-deep">Alterações não salvas</span>}
          <button onClick={salvar} disabled={salvando} className="rounded-lg bg-wine-deep px-5 py-2.5 text-sm font-medium text-white">
            {salvando ? "Salvando…" : "Salvar plano"}
          </button>
        </div>
      </div>

      {/* Resumo */}
      <div className="mb-6 grid grid-cols-5 gap-3">
        <Cartao
          titulo="Necessidade de caixa"
          valor={r.valeCaixa < 0 ? brl(-r.valeCaixa) : "não há"}
          nota={r.mesVale ? `pior momento em ${rotuloMes(r.mesVale)}` : "o caixa nunca fica negativo"}
          destaque
        />
        <Cartao titulo="Resultado positivo a partir de" valor={r.breakEven ? rotuloMes(r.breakEven) : "não chega"} nota="e se mantém até o fim" />
        <Cartao titulo={`Receita em ${p.horizonte_meses} meses`} valor={brl(r.receitaTotal)} nota={`resultado ${brl(r.resultadoTotal)}`} />
        <Cartao titulo="Clientes pagando no fim" valor={num(r.clientesFinal)} nota={`${rotuloMes(r.meses[r.meses.length - 1]?.mes ?? p.inicio)}`} />
        <Cartao
          titulo="Mensalidade média (mix final)"
          valor={r.ticketMedioMensalidade ? brl(r.ticketMedioMensalidade) : "—"}
          nota="pelo mix da última fase"
        />
      </div>

      <Secao
        titulo="Preço por porte de cliente"
        ajuda="O porte define as horas de consultoria (preço = horas × valor-hora) e a mensalidade. A consultoria é cobrada durante a implantação; a mensalidade começa no mês seguinte."
      >
        <div className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px]">
          <label className="flex items-center gap-2">
            Valor-hora da consultoria
            <CampoNumero valor={p.valor_hora_consultoria} onChange={(v) => mudar((d) => void (d.valor_hora_consultoria = v))} prefixo="R$" />
          </label>
          <label className="flex items-center gap-2">
            Base
            <CampoNumero valor={p.horas.base} onChange={(v) => mudar((d) => void (d.horas.base = v))} largura="w-16" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Áreas na base
            <CampoNumero valor={p.horas.areas_inclusas} onChange={(v) => mudar((d) => void (d.horas.areas_inclusas = v))} largura="w-14" />
          </label>
          <label className="flex items-center gap-2">
            Canal a mais
            <CampoNumero valor={p.horas.canal_extra} onChange={(v) => mudar((d) => void (d.horas.canal_extra = v))} largura="w-14" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Por loja
            <CampoNumero valor={p.horas.por_loja} onChange={(v) => mudar((d) => void (d.horas.por_loja = v))} largura="w-14" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Lojas na base (só varejo)
            <CampoNumero
              valor={p.horas.lojas_inclusas_so_varejo}
              onChange={(v) => mudar((d) => void (d.horas.lojas_inclusas_so_varejo = v))}
              largura="w-14"
            />
          </label>
          <label className="flex items-center gap-2">
            Área a mais
            <CampoNumero valor={p.horas.area_extra} onChange={(v) => mudar((d) => void (d.horas.area_extra = v))} largura="w-14" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Ritmo
            <CampoNumero valor={p.horas.horas_mes} onChange={(v) => mudar((d) => void (d.horas.horas_mes = v))} largura="w-14" sufixo="h/mês" />
          </label>
        </div>
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-border text-left text-[11px] text-text-muted">
              <th className="py-2">Porte</th>
              <th>Canais a mais</th>
              <th>Tem varejo</th>
              <th>Lojas</th>
              <th>Áreas</th>
              <th className="text-right">Horas</th>
              <th className="text-right">Prazo</th>
              <th className="text-right">Consultoria</th>
              <th className="text-right">Mensalidade</th>
            </tr>
          </thead>
          <tbody>
            {p.portes.map((po, i) => {
              const horas = horasDoPorte(po, p.horas);
              const set = (fn: (x: Porte) => void) => mudar((d) => fn(d.portes[i]));
              return (
                <tr key={po.id} className="border-b border-border-soft">
                  <td className="py-2">
                    <input className="input !py-1.5 w-28" value={po.nome} onChange={(e) => set((x) => void (x.nome = e.target.value))} />
                  </td>
                  <td>
                    <CampoNumero valor={po.canais} onChange={(v) => set((x) => void (x.canais = v))} largura="w-14" />
                  </td>
                  <td>
                    <input type="checkbox" checked={po.varejo} onChange={(e) => set((x) => void (x.varejo = e.target.checked))} />
                  </td>
                  <td>
                    <CampoNumero valor={po.lojas} onChange={(v) => set((x) => void (x.lojas = v))} largura="w-14" />
                  </td>
                  <td>
                    <CampoNumero valor={po.areas} onChange={(v) => set((x) => void (x.areas = v))} largura="w-14" />
                  </td>
                  <td className="text-right font-medium">{num(horas)} h</td>
                  <td className="text-right">{num(horas / Math.max(1, p.horas.horas_mes))} meses</td>
                  <td className="text-right font-medium">{brl(horas * p.valor_hora_consultoria)}</td>
                  <td className="text-right">
                    <CampoNumero valor={po.mensalidade} onChange={(v) => set((x) => void (x.mensalidade = v))} prefixo="R$" />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-2 text-[11px] text-text-faint">
          Canais: atacado, varejo e e-commerce. &quot;Canais a mais&quot; conta além do primeiro. Só varejo: as lojas acima das que a base
          inclui somam horas. Varejo junto com outro canal: conta como canal a mais, com horas por loja no lugar das horas do canal.
        </p>
      </Secao>

      <Secao titulo="Testes" ajuda="Clientes que testam a plataforma antes da venda. Depois do teste, viram pagantes na proporção de conversão.">
        <div className="mb-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px]">
          <label className="flex items-center gap-2">
            Duração do teste
            <CampoNumero valor={p.meses_teste} onChange={(v) => mudar((d) => void (d.meses_teste = v))} largura="w-14" sufixo="meses" />
          </label>
          <label className="flex items-center gap-2">
            Viram pagantes
            <CampoPct valor={p.conversao_testes_pct} onChange={(v) => mudar((d) => void (d.conversao_testes_pct = v))} />
          </label>
          <label className="flex items-center gap-2">
            Consultoria cobrada no teste
            <CampoPct valor={p.testes_pagam_consultoria_pct} onChange={(v) => mudar((d) => void (d.testes_pagam_consultoria_pct = v))} />
          </label>
        </div>
        <div className="flex flex-col gap-2">
          {p.testes.map((t, i) => (
            <div key={i} className="flex items-center gap-3 text-[12.5px]">
              <CampoMes valor={t.mes} onChange={(v) => mudar((d) => void (d.testes[i].mes = v))} />
              <CampoNumero valor={t.quantidade} onChange={(v) => mudar((d) => void (d.testes[i].quantidade = v))} largura="w-14" sufixo="cliente(s)" />
              <select className="input !py-1.5 w-32" value={t.porte} onChange={(e) => mudar((d) => void (d.testes[i].porte = e.target.value))}>
                {p.portes.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.nome}
                  </option>
                ))}
              </select>
              <button className="text-xs text-danger" onClick={() => mudar((d) => void d.testes.splice(i, 1))}>
                remover
              </button>
            </div>
          ))}
          <button
            className="self-start text-xs font-medium text-primary-deep"
            onClick={() => mudar((d) => void d.testes.push({ mes: p.inicio, quantidade: 1, porte: portesIds[0] ?? "base" }))}
          >
            + teste
          </button>
        </div>
      </Secao>

      <Secao
        titulo="Fases e vendas"
        ajuda="Cada fase começa num mês, com um número de vendas no primeiro mês que cresce por mês, e um mix de porte. Vendas aqui são estimativa: ajuste até o plano fazer sentido."
      >
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-border text-left text-[11px] text-text-muted">
              <th className="py-2">Fase</th>
              <th>Início</th>
              <th>Vendas no 1º mês</th>
              <th>Crescimento/mês</th>
              {p.portes.map((po) => (
                <th key={po.id}>Mix {po.nome}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {p.fases.map((f, i) => {
              const set = (fn: (x: Fase) => void) => mudar((d) => fn(d.fases[i]));
              const soma = p.portes.reduce((s, po) => s + (f.mix[po.id] ?? 0), 0);
              return (
                <tr key={i} className="border-b border-border-soft">
                  <td className="py-2">
                    <input className="input !py-1.5 w-40" value={f.nome} onChange={(e) => set((x) => void (x.nome = e.target.value))} />
                  </td>
                  <td>
                    <CampoMes valor={f.inicio} onChange={(v) => set((x) => void (x.inicio = v))} />
                  </td>
                  <td>
                    <CampoNumero valor={f.vendas_mes} onChange={(v) => set((x) => void (x.vendas_mes = v))} largura="w-16" />
                  </td>
                  <td>
                    <CampoPct valor={f.crescimento_pct} onChange={(v) => set((x) => void (x.crescimento_pct = v))} />
                  </td>
                  {p.portes.map((po) => (
                    <td key={po.id}>
                      <CampoNumero valor={f.mix[po.id] ?? 0} onChange={(v) => set((x) => void (x.mix[po.id] = v))} largura="w-14" sufixo="%" />
                    </td>
                  ))}
                  <td className="text-right">
                    {soma !== 100 && <span className="mr-2 text-[11px] text-cream-deep">soma {num(soma)}%</span>}
                    <button className="text-xs text-danger" onClick={() => mudar((d) => void d.fases.splice(i, 1))}>
                      remover
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <button
          className="mt-2 text-xs font-medium text-primary-deep"
          onClick={() =>
            mudar((d) =>
              void d.fases.push({
                nome: "Nova fase",
                inicio: p.fases[p.fases.length - 1]?.inicio ?? p.inicio,
                vendas_mes: 1,
                crescimento_pct: 0,
                mix: Object.fromEntries(p.portes.map((po, i) => [po.id, i === 0 ? 100 : 0])),
              }),
            )
          }
        >
          + fase
        </button>
      </Secao>

      <Secao titulo="Contratos, preços, impostos e caixa">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
          <label className="flex items-center gap-2">
            Início do plano
            <CampoMes valor={p.inicio} onChange={(v) => mudar((d) => void (d.inicio = v))} />
          </label>
          <label className="flex items-center gap-2">
            Horizonte
            <CampoNumero valor={p.horizonte_meses} onChange={(v) => mudar((d) => void (d.horizonte_meses = v))} largura="w-14" sufixo="meses" />
          </label>
          <label className="flex items-center gap-2">
            Renovam no aniversário do contrato (anual)
            <CampoPct valor={p.renovacao_anual_pct} onChange={(v) => mudar((d) => void (d.renovacao_anual_pct = v))} />
          </label>
          <label className="flex items-center gap-2">
            Reajuste anual dos preços
            <CampoPct valor={p.reajuste_anual_pct} onChange={(v) => mudar((d) => void (d.reajuste_anual_pct = v))} />
          </label>
          <label className="flex items-center gap-2">
            Imposto
            <select
              className="input !py-1.5 w-44"
              value={p.imposto.modo}
              onChange={(e) => mudar((d) => void (d.imposto.modo = e.target.value as "fixo" | "simples"))}
            >
              <option value="fixo">Alíquota fixa</option>
              <option value="simples">Simples (Fator R)</option>
            </select>
            {p.imposto.modo === "fixo" && <CampoPct valor={p.imposto.aliquota} onChange={(v) => mudar((d) => void (d.imposto.aliquota = v))} />}
          </label>
          <label className="flex items-center gap-2">
            Caixa inicial
            <CampoNumero valor={p.caixa_inicial} onChange={(v) => mudar((d) => void (d.caixa_inicial = v))} prefixo="R$" largura="w-28" />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-text-faint">
          Contrato de 12 meses: o cliente só pode sair no aniversário. &quot;Simples (Fator R)&quot; calcula a alíquota efetiva pelo anexo III
          ou V, a partir da folha (linhas marcadas como folha nas regras).
        </p>
      </Secao>

      <Secao
        titulo="Custos deste plano"
        ajuda="As regras de cada linha valem para todos os planos. Aqui você escolhe o que entra nesta versão."
      >
        <label className="mb-3 flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" checked={p.incluir_evolucao} onChange={(e) => mudar((d) => void (d.incluir_evolucao = e.target.checked))} />
          Incluir as linhas de <b>evolução</b> (contratações e investimentos para crescer)
        </label>
        <TabelaRegras regras={regras} premissas={p} meses={r.meses} onToggle={(rid, on) => mudar((d) => {
          d.regras_desligadas = on ? d.regras_desligadas.filter((x) => x !== rid) : [...d.regras_desligadas, rid];
        })} />
        <Link href="/plano-mestre/regras" className="mt-3 inline-block text-xs font-medium">
          Editar as regras de custo →
        </Link>
      </Secao>

      <Secao titulo="Resultado">
        <div className="mb-3 flex items-center gap-2 text-xs">
          <button onClick={() => setVisao("ano")} className={`rounded-md px-3 py-1.5 ${visao === "ano" ? "bg-wine-deep text-white" : "border border-border"}`}>
            Por ano
          </button>
          <button onClick={() => setVisao("mes")} className={`rounded-md px-3 py-1.5 ${visao === "mes" ? "bg-wine-deep text-white" : "border border-border"}`}>
            Mês a mês
          </button>
          <label className="ml-4 flex items-center gap-1.5">
            <input type="checkbox" checked={detalhar} onChange={(e) => setDetalhar(e.target.checked)} />
            detalhar custos por linha
          </label>
        </div>
        <TabelaResultado meses={r.meses} visao={visao} detalhar={detalhar} regras={r.regrasUsadas} />
      </Secao>
    </div>
  );
}

function Cartao({ titulo, valor, nota, destaque }: { titulo: string; valor: string; nota?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-xl border p-4 ${destaque ? "border-wine bg-wine-soft" : "border-border bg-surface"}`}>
      <div className="text-[11px] text-text-muted">{titulo}</div>
      <div className="mt-1 font-heading text-[19px] font-semibold">{valor}</div>
      {nota && <div className="mt-0.5 text-[11px] text-text-faint">{nota}</div>}
    </div>
  );
}

function TabelaRegras({
  regras,
  premissas,
  meses,
  onToggle,
}: {
  regras: Regra[];
  premissas: Premissas;
  meses: MesPlano[];
  onToggle: (id: string, on: boolean) => void;
}) {
  const visiveis = regras.filter((r) => r.ativo && r.grupo !== "programa");
  const anos = Math.ceil(meses.length / 12);
  return (
    <table className="w-full text-[12px]">
      <thead>
        <tr className="border-b border-border text-left text-[11px] text-text-muted">
          <th className="py-2">Entra</th>
          <th>Linha</th>
          <th>Conta</th>
          <th>Grupo</th>
          <th>Origem</th>
          {Array.from({ length: anos }, (_, a) => (
            <th key={a} className="text-right">
              Ano {a + 1}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {visiveis.map((r) => {
          const desligada = premissas.regras_desligadas.includes(r.id);
          const foraDoGrupo = r.grupo === "evolucao" && !premissas.incluir_evolucao;
          return (
            <tr key={r.id} className={`border-b border-border-soft ${desligada || foraDoGrupo ? "text-text-faint" : ""}`}>
              <td className="py-1.5">
                <input type="checkbox" checked={!desligada} disabled={foraDoGrupo} onChange={(e) => onToggle(r.id, e.target.checked)} />
              </td>
              <td>{r.nome}</td>
              <td className="text-text-muted">{r.codigo}</td>
              <td>{r.grupo === "estrutura" ? "estrutura" : "evolução"}</td>
              <td>
                <EtiquetaOrigem origem={r.origem} />
              </td>
              {Array.from({ length: anos }, (_, a) => {
                const v = meses.slice(a * 12, a * 12 + 12).reduce((s, m) => s + (m.porRegra[r.id] ?? 0), 0);
                return (
                  <td key={a} className="text-right tabular-nums">
                    {v ? brl(v) : "—"}
                  </td>
                );
              })}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type Coluna = { rotulo: string; meses: MesPlano[] };

function TabelaResultado({ meses, visao, detalhar, regras }: { meses: MesPlano[]; visao: "ano" | "mes"; detalhar: boolean; regras: Regra[] }) {
  const colunas: Coluna[] =
    visao === "mes"
      ? meses.map((m) => ({ rotulo: rotuloMes(m.mes), meses: [m] }))
      : Array.from({ length: Math.ceil(meses.length / 12) }, (_, a) => {
          const fatia = meses.slice(a * 12, a * 12 + 12);
          return { rotulo: `Ano ${a + 1} (${rotuloMes(fatia[0].mes)}–${rotuloMes(fatia[fatia.length - 1].mes)})`, meses: fatia };
        });

  const soma = (c: Coluna, f: (m: MesPlano) => number) => c.meses.reduce((s, m) => s + f(m), 0);
  const ultimo = (c: Coluna, f: (m: MesPlano) => number) => f(c.meses[c.meses.length - 1]);

  type Linha = { rotulo: string; valor: (c: Coluna) => string; forte?: boolean; recuo?: boolean; separador?: boolean };
  const linhas: Linha[] = [
    { rotulo: "Fase", valor: (c) => c.meses[c.meses.length - 1].fase ?? "—" },
    { rotulo: "Vendas novas", valor: (c) => num(soma(c, (m) => m.vendasNovas)) },
    { rotulo: "Clientes em teste (fim)", valor: (c) => num(ultimo(c, (m) => m.clientesTeste)) },
    { rotulo: "Clientes em implantação (fim)", valor: (c) => num(ultimo(c, (m) => m.clientesImplantacao)) },
    { rotulo: "Clientes pagando mensalidade (fim)", valor: (c) => num(ultimo(c, (m) => m.clientesAtivos)) },
    { rotulo: "Horas de consultoria", valor: (c) => num(soma(c, (m) => m.horasConsultoria)) },
    { rotulo: "Receita de consultoria", valor: (c) => brl(soma(c, (m) => m.receitaConsultoria)), separador: true },
    { rotulo: "Receita de mensalidades", valor: (c) => brl(soma(c, (m) => m.receitaMensalidade)) },
    { rotulo: "Receita bruta", valor: (c) => brl(soma(c, (m) => m.receita)), forte: true },
    { rotulo: "(−) Impostos", valor: (c) => brl(-soma(c, (m) => m.impostos)) },
  ];
  for (const l of LINHAS_DRE) {
    const regrasDaLinha = regras.filter((r) => linhaDreDoCodigo(r.codigo) === l.value);
    if (regrasDaLinha.length === 0) continue;
    linhas.push({ rotulo: `(−) ${l.label}`, valor: (c) => brl(-soma(c, (m) => m.custos[l.value])) });
    if (detalhar) {
      for (const r of regrasDaLinha) linhas.push({ rotulo: r.nome, recuo: true, valor: (c) => brl(-soma(c, (m) => m.porRegra[r.id] ?? 0)) });
    }
  }
  linhas.push(
    { rotulo: "Resultado", valor: (c) => brl(soma(c, (m) => m.resultado)), forte: true, separador: true },
    { rotulo: "Margem sobre a receita", valor: (c) => {
      const rec = soma(c, (m) => m.receita);
      return rec > 0 ? pct(soma(c, (m) => m.resultado) / rec) : "—";
    } },
    { rotulo: "Caixa acumulado (fim)", valor: (c) => brl(ultimo(c, (m) => m.caixa)), forte: true },
  );

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-border text-[11px] text-text-muted">
            <th className="sticky left-0 bg-surface py-2 text-left" />
            {colunas.map((c) => (
              <th key={c.rotulo} className="whitespace-nowrap px-2 text-right font-medium">
                {c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l) => (
            <tr key={l.rotulo} className={`${l.separador ? "border-t border-border" : ""} ${l.forte ? "font-semibold" : ""}`}>
              <td className={`sticky left-0 whitespace-nowrap bg-surface py-1.5 pr-4 ${l.recuo ? "pl-4 text-text-muted" : ""}`}>{l.rotulo}</td>
              {colunas.map((c) => (
                <td key={c.rotulo} className="whitespace-nowrap px-2 text-right tabular-nums">
                  {l.valor(c)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
