"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  aplicarProduto,
  calcularIndicadores,
  CONVERSAO_WOW,
  indicadoresPorAno,
  LINHAS_DRE,
  linhaDreDoCodigo,
  rotuloMes,
  simularPlano,
  type Fase,
  type MesPlano,
  type Premissas,
  type ProdutoConfig,
  type ProgramaCenario,
  type Regra,
} from "@/lib/plano-mestre";
import { PainelProgramas, PainelIndicadores, type ProgramaCaptacao } from "./paineis";
import { TabelaLinhas } from "./linhas";
import type { ParametrosTributarios } from "@/lib/impostos";
import { salvarPremissas } from "../../actions";
import { CampoMes, CampoNumero, CampoPct, Secao } from "../../campos";
import { brl, num, pct } from "../../formato";

type Props = {
  id: string;
  nomeInicial: string;
  isBase: boolean;
  premissasIniciais: Premissas;
  regras: Regra[];
  produto: ProdutoConfig | null;
  programasCaptacao: ProgramaCaptacao[];
  tributos: ParametrosTributarios;
};

export function PlanoEditor({ id, nomeInicial, isBase, premissasIniciais, regras, produto, programasCaptacao, tributos }: Props) {
  const [nome, setNome] = useState(nomeInicial);
  const [p, setP] = useState<Premissas>(premissasIniciais);
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const [visao, setVisao] = useState<"ano" | "mes">("ano");
  const [detalhar, setDetalhar] = useState(false);

  const pCalculo = useMemo(() => aplicarProduto(p, produto), [p, produto]);
  const r = useMemo(() => simularPlano(pCalculo, regras, tributos), [pCalculo, regras, tributos]);
  const ind = useMemo(() => calcularIndicadores(r, pCalculo), [r, pCalculo]);
  const porAno = useMemo(() => indicadoresPorAno(r), [r]);
  const modoMrr = p.crescimento.modo === "mrr";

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

  const portesIds = pCalculo.portes.map((po) => po.id);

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
      <div className="mb-6 grid grid-cols-3 gap-3 xl:grid-cols-6">
        <Cartao
          titulo="Necessidade de caixa"
          valor={r.valeCaixa < 0 ? brl(-r.valeCaixa) : "não há"}
          nota={r.mesVale ? `pior momento em ${rotuloMes(r.mesVale)}` : "o caixa nunca fica negativo"}
          destaque
        />
        <Cartao
          titulo="Caixa com os programas"
          valor={r.totalAportes > 0 ? (r.valeComProgramas < 0 ? `falta ${brl(-r.valeComProgramas)}` : "cobre") : "sem programa"}
          nota={r.totalAportes > 0 ? `aportes de ${brl(r.totalAportes)}` : "inclua um programa abaixo"}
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

      <Secao titulo="Produto" ajuda="Preços e horas vêm do Produto e valem para todos os cenários.">
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-border text-left text-[11px] text-text-muted">
              <th className="py-2">Porte</th>
              <th className="text-right">Horas de consultoria</th>
              <th className="text-right">Consultoria</th>
              <th className="text-right">Mensalidade</th>
            </tr>
          </thead>
          <tbody>
            {r.porte.map((po) => (
              <tr key={po.id} className="border-b border-border-soft">
                <td className="py-1.5">{po.nome}</td>
                <td className="text-right">{num(po.horas)} h</td>
                <td className="text-right">{brl(po.consultoria)}</td>
                <td className="text-right">{brl(po.mensalidade)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Link href="/planos/produto" className="mt-2 inline-block text-xs font-medium">
          Editar o produto →
        </Link>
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
                {pCalculo.portes.map((po) => (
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
        titulo="Crescimento das vendas"
        ajuda="O % de crescimento é aplicado sobre a carteira contratada (clientes em implantação + pagando). O resultado vira número inteiro de clientes e a sobra passa para o mês seguinte. O % cai em linha reta do inicial ao final conforme a receita dos últimos 12 meses se aproxima da receita de virada."
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
          <label className="flex items-center gap-2">
            Modelo
            <select
              className="input !py-1.5 w-72"
              value={p.crescimento.modo}
              onChange={(e) => mudar((d) => void (d.crescimento.modo = e.target.value as "mrr" | "fases"))}
            >
              <option value="mrr">% de crescimento sobre a carteira (MRR)</option>
              <option value="fases">Vendas por fase (modelo antigo)</option>
            </select>
          </label>
          {modoMrr && (
            <>
              <label className="flex items-center gap-2">
                No começo
                <CampoPct valor={p.crescimento.inicial} onChange={(v) => mudar((d) => void (d.crescimento.inicial = v))} />
                ao mês
              </label>
              <label className="flex items-center gap-2">
                Chega a
                <CampoPct valor={p.crescimento.final} onChange={(v) => mudar((d) => void (d.crescimento.final = v))} />
                ao mês com receita de 12 meses de
                <CampoNumero
                  valor={p.crescimento.receita_virada}
                  onChange={(v) => mudar((d) => void (d.crescimento.receita_virada = v))}
                  prefixo="R$"
                  largura="w-32"
                />
              </label>
              <label className="flex items-center gap-2">
                Sócias que vendem
                <CampoNumero valor={p.socias_vendas} onChange={(v) => mudar((d) => void (d.socias_vendas = v))} largura="w-12" />
              </label>
            </>
          )}
        </div>
        <p className="mt-2 text-[11px] text-text-faint">
          Referência (internacional, sem equivalente nacional confiável): os 10% de SaaS que mais crescem avançam 10% a 17% ao mês no
          começo e 6% a 7% ao mês na maturidade (ChartMogul). Plano base sem investidor: 10% → 6%. A virada em R$ 4,8 mi/ano é o limite
          do Simples e o marco de escala do Sebrae.
        </p>
      </Secao>

      {modoMrr && (
        <Secao
          titulo="Consultoria e assinatura direta"
          ajuda="A consultoria cresce no próprio ritmo (produto maduro) e é limitada às consultorias que cabem ao mesmo tempo. Toda consultoria gera uma assinatura. O que a carteira de assinaturas precisa crescer além disso vira assinatura direta, com implementação cobrada à parte."
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={p.consultoria.ativa} onChange={(e) => mudar((d) => void (d.consultoria.ativa = e.target.checked))} />
              calcular a consultoria separada
            </label>
            {p.consultoria.ativa && (
              <>
                <label className="flex items-center gap-2">
                  Começa em
                  <CampoMes valor={p.consultoria.inicio} onChange={(v) => mudar((d) => void (d.consultoria.inicio = v))} />
                  com
                  <CampoNumero valor={p.consultoria.vendas_mes} onChange={(v) => mudar((d) => void (d.consultoria.vendas_mes = v))} largura="w-14" />
                  venda(s)/mês
                </label>
                <label className="flex items-center gap-2">
                  Cresce
                  <CampoPct valor={p.consultoria.crescimento_inicial_ano} onChange={(v) => mudar((d) => void (d.consultoria.crescimento_inicial_ano = v))} />
                  ao ano no começo e
                  <CampoPct valor={p.consultoria.crescimento_final_ano} onChange={(v) => mudar((d) => void (d.consultoria.crescimento_final_ano = v))} />
                  ao ano na virada
                </label>
                <label className="flex items-center gap-2">
                  Até
                  <CampoNumero
                    valor={p.consultoria.capacidade_simultanea}
                    onChange={(v) => mudar((d) => void (d.consultoria.capacidade_simultanea = v))}
                    largura="w-14"
                  />
                  consultorias ao mesmo tempo
                </label>
              </>
            )}
            <label className="flex items-center gap-2">
              Implementação da assinatura direta
              <CampoNumero
                valor={p.assinatura_direta.preco_implantacao}
                onChange={(v) => mudar((d) => void (d.assinatura_direta.preco_implantacao = v))}
                prefixo="R$"
                largura="w-28"
              />
              em
              <CampoNumero valor={p.assinatura_direta.parcelas} onChange={(v) => mudar((d) => void (d.assinatura_direta.parcelas = v))} largura="w-12" />
              parcelas
            </label>
          </div>
          <p className="mt-2 text-[11px] text-text-faint">
            Referência: o mercado brasileiro de consultoria em gestão cresce 3,8% ao ano (Mordor Intelligence, 2025–2031); a SPI Research
            considera 10% ao ano saudável. 10 consultorias simultâneas = 320 h/mês das duas sócias.
          </p>
        </Secao>
      )}

      <Secao
        titulo="Fases e vendas"
        ajuda={
          modoMrr
            ? "Cada fase começa num mês, com um mínimo de vendas por mês (fase com mínimo 0 não vende) e um mix de porte."
            : "Cada fase começa num mês, com um número de vendas no primeiro mês que cresce por mês, e um mix de porte."
        }
      >
        <table className="w-full text-[12.5px]">
          <thead>
            <tr className="border-b border-border text-left text-[11px] text-text-muted">
              <th className="py-2">Fase</th>
              <th>Início</th>
              <th>{modoMrr ? "Vendas mínimas/mês" : "Vendas no 1º mês"}</th>
              {!modoMrr && <th>Crescimento/mês</th>}
              {pCalculo.portes.map((po) => (
                <th key={po.id}>Mix {po.nome}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {p.fases.map((f, i) => {
              const set = (fn: (x: Fase) => void) => mudar((d) => fn(d.fases[i]));
              const soma = pCalculo.portes.reduce((s, po) => s + (f.mix[po.id] ?? 0), 0);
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
                  {!modoMrr && (
                    <td>
                      <CampoPct valor={f.crescimento_pct} onChange={(v) => set((x) => void (x.crescimento_pct = v))} />
                    </td>
                  )}
                  {pCalculo.portes.map((po) => (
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
                mix: Object.fromEntries(pCalculo.portes.map((po, i) => [po.id, i === 0 ? 100 : 0])),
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
        titulo="Programas: fomento, aceleração e investimento"
        ajuda="Aportes entram no caixa, não no resultado. Traga um programa de Captação de Investimentos e Fomentos ou crie um hipotético para comparar valores."
      >
        <PainelProgramas
          premissas={p}
          resultado={r}
          programasCaptacao={programasCaptacao}
          onChange={(programas: ProgramaCenario[]) => mudar((d) => void (d.programas = programas))}
          onRodada={(rodada) => mudar((d) => void (d.rodada = rodada))}
          conversaoPadrao={CONVERSAO_WOW}
        />
      </Secao>

      <Secao titulo="Indicadores do cenário">
        <PainelIndicadores ind={ind} anos={porAno} />
      </Secao>

      <Secao
        titulo="Custos deste plano"
        ajuda="Uma linha por conta do plano de contas, somada por ano. Clique na linha para ver o que a compõe, até quando vale cada item e os valores mês a mês. As regras valem para todos os planos; aqui você escolhe o que entra nesta versão."
      >
        <label className="mb-3 flex items-center gap-2 text-[12.5px]">
          <input type="checkbox" checked={p.incluir_evolucao} onChange={(e) => mudar((d) => void (d.incluir_evolucao = e.target.checked))} />
          Incluir as linhas de <b>evolução</b> (contratações e investimentos para crescer)
        </label>
        <TabelaLinhas
          regras={regras}
          premissas={p}
          meses={r.meses}
          onToggle={(rid, on) =>
            mudar((d) => {
              d.regras_desligadas = on ? d.regras_desligadas.filter((x) => x !== rid) : [...d.regras_desligadas, rid];
            })
          }
        />
        <Link href="/planos/custos" className="mt-3 inline-block text-xs font-medium">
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
    { rotulo: "com consultoria", recuo: true, valor: (c) => num(soma(c, (m) => m.vendasConsultoria)) },
    { rotulo: "assinatura direta", recuo: true, valor: (c) => num(soma(c, (m) => m.vendasDiretas)) },
    { rotulo: "Carteira contratada (fim)", valor: (c) => num(ultimo(c, (m) => m.carteira)) },
    { rotulo: "MRR contratado (fim)", valor: (c) => brl(ultimo(c, (m) => m.mrrContratado)) },
    {
      rotulo: "Crescimento planejado / efetivo (mês)",
      valor: (c) => {
        const u = c.meses[c.meses.length - 1];
        return `${pct(u.crescimentoAlvo, 1)} / ${u.crescimentoEfetivo == null ? "—" : pct(u.crescimentoEfetivo, 1)}`;
      },
    },
    { rotulo: "Pessoas em vendas (fim)", valor: (c) => num(ultimo(c, (m) => m.equipeVendas)) },
    { rotulo: "Clientes em teste (fim)", valor: (c) => num(ultimo(c, (m) => m.clientesTeste)) },
    { rotulo: "Clientes em implantação (fim)", valor: (c) => num(ultimo(c, (m) => m.clientesImplantacao)) },
    { rotulo: "Clientes pagando mensalidade (fim)", valor: (c) => num(ultimo(c, (m) => m.clientesAtivos)) },
    { rotulo: "Horas de consultoria", valor: (c) => num(soma(c, (m) => m.horasConsultoria)) },
    { rotulo: "Receita de consultoria", valor: (c) => brl(soma(c, (m) => m.receitaConsultoria)), separador: true },
    { rotulo: "Receita de implementação (assinatura direta)", valor: (c) => brl(soma(c, (m) => m.receitaImplantacao)) },
    { rotulo: "Receita de mensalidades", valor: (c) => brl(soma(c, (m) => m.receitaMensalidade)) },
    { rotulo: "Receita bruta", valor: (c) => brl(soma(c, (m) => m.receita)), forte: true },
    { rotulo: "(−) Impostos", valor: (c) => brl(-soma(c, (m) => m.impostos)) },
    {
      rotulo: "Regime (fim do período)",
      recuo: true,
      valor: (c) =>
        ({ fixo: "alíquota fixa", simples_iii: "Simples – Anexo III", simples_v: "Simples – Anexo V", presumido: "Lucro presumido" })[
          c.meses[c.meses.length - 1].regime
        ],
    },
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
    { rotulo: "Caixa acumulado sem programas (fim)", valor: (c) => brl(ultimo(c, (m) => m.caixaSemProgramas)), forte: true },
    { rotulo: "(+) Aportes dos programas", valor: (c) => brl(soma(c, (m) => m.aportes)), separador: true },
    { rotulo: "Caixa acumulado com programas (fim)", valor: (c) => brl(ultimo(c, (m) => m.caixa)), forte: true },
    {
      rotulo: "Fator R (folha ÷ receita, 12 meses)",
      valor: (c) => {
        const v = c.meses[c.meses.length - 1].fatorR;
        return v == null ? "—" : `${pct(v, 0)}${v < 0.28 ? " ⚠" : ""}`;
      },
    },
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
