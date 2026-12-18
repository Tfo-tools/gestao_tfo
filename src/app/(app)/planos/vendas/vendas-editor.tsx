"use client";

import { useMemo, useState, useTransition } from "react";
import type { CambioPlano } from "@/lib/plano-mestre-dados";
import Link from "next/link";
import { aplicarProduto, MATURIDADE_PADRAO, rotuloMes, simularPlano, type Fase, type Premissas, type ProdutoConfig, type ProgramaExecucao, type Regra } from "@/lib/plano-mestre";
import type { ParametrosTributarios } from "@/lib/impostos";
import { salvarPremissas } from "../actions";
import { CampoMes, CampoNumero, CampoPct, CampoPctOpcional, Secao } from "../campos";
import { brl, num, pct } from "../formato";
import { BotoesVisao, CabecalhoGrade, montarColunas, somaCol, ultimoCol, type Coluna, type Visao } from "../grade";

type Props = {
  id: string;
  premissasIniciais: Premissas;
  regras: Regra[];
  produto: ProdutoConfig | null;
  tributos: ParametrosTributarios;
  programasAprovados: ProgramaExecucao[];
  cambio: CambioPlano;
};

export function VendasEditor({ id, premissasIniciais, regras, produto, tributos, programasAprovados, cambio }: Props) {
  const [p, setP] = useState<Premissas>(premissasIniciais);
  const [sujo, setSujo] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [salvando, iniciar] = useTransition();
  const [visao, setVisao] = useState<Visao>("ano");

  const pCalculo = useMemo(() => aplicarProduto(p, produto), [p, produto]);
  const r = useMemo(
    () => simularPlano(pCalculo, regras, tributos, programasAprovados, cambio),
    [pCalculo, regras, tributos, programasAprovados, cambio],
  );
  const modoMrr = p.crescimento.modo === "mrr";
  const portesIds = pCalculo.portes.map((po) => po.id);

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
      const res = await salvarPremissas(id, p);
      setMsg(res.error ?? "Vendas salvas.");
      if (!res.error) setSujo(false);
    });
  }

  const colunas = montarColunas(r.meses, visao);
  const linhas: { rotulo: string; valor: (c: Coluna) => string; forte?: boolean; recuo?: boolean }[] = [
    { rotulo: "Vendas novas", valor: (c) => num(somaCol(c, (m) => m.vendasNovas)), forte: true },
    { rotulo: "com consultoria das sócias", valor: (c) => num(somaCol(c, (m) => m.vendasConsultoria)), recuo: true },
    { rotulo: "assinatura direta", valor: (c) => num(somaCol(c, (m) => m.vendasDiretas)), recuo: true },
    { rotulo: "Carteira contratada (fim)", valor: (c) => num(ultimoCol(c, (m) => m.carteira)) },
    { rotulo: "Clientes pagando mensalidade (fim)", valor: (c) => num(ultimoCol(c, (m) => m.clientesAtivos)) },
    { rotulo: "saíram na renovação", valor: (c) => num(somaCol(c, (m) => m.saidas)), recuo: true },
    ...(p.maturidade.ativo
      ? [
          {
            rotulo: "Fase de maturidade (fim) · churn na renovação",
            valor: (c: Coluna) => {
              const u = c.meses[c.meses.length - 1];
              return `${u.faseMaturidade ?? "—"} · ${pct(u.churnRenovacao, 1)}`;
            },
          },
        ]
      : []),
    { rotulo: "MRR contratado (fim)", valor: (c) => brl(ultimoCol(c, (m) => m.mrrContratado)) },
    {
      rotulo: "Crescimento planejado / efetivo (mês)",
      valor: (c) => {
        const u = c.meses[c.meses.length - 1];
        return `${pct(u.crescimentoAlvo, 1)} / ${u.crescimentoEfetivo == null ? "—" : pct(u.crescimentoEfetivo, 1)}`;
      },
    },
    { rotulo: "Horas de consultoria", valor: (c) => num(somaCol(c, (m) => m.horasConsultoria)) },
    { rotulo: "Receita de consultoria", valor: (c) => brl(somaCol(c, (m) => m.receitaConsultoria)) },
    { rotulo: "Receita de implementação", valor: (c) => brl(somaCol(c, (m) => m.receitaImplantacao)) },
    { rotulo: "Receita de mensalidades", valor: (c) => brl(somaCol(c, (m) => m.receitaMensalidade)) },
    { rotulo: "Receita bruta", valor: (c) => brl(somaCol(c, (m) => m.receita)), forte: true },
  ];

  return (
    <div className="max-w-[1180px]">
      <div className="mb-5 flex items-center justify-end gap-3">
        {msg && <span className="text-xs text-text-muted">{msg}</span>}
        {sujo && !msg && <span className="text-xs text-cream-deep">Alterações não salvas</span>}
        <button onClick={salvar} disabled={salvando} className="rounded-lg bg-wine-deep px-5 py-2.5 text-sm font-medium text-white">
          {salvando ? "Salvando…" : "Salvar vendas"}
        </button>
      </div>

      <Secao titulo="Vendas e receita do cenário">
        <div className="mb-3">
          <BotoesVisao visao={visao} onChange={setVisao} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <CabecalhoGrade colunas={colunas} visao={visao} />
            <tbody>
              {linhas.map((l) => (
                <tr key={l.rotulo} className={l.forte ? "border-t border-border font-semibold" : ""}>
                  <td className={`sticky left-0 z-10 whitespace-nowrap bg-surface py-1.5 pr-4 ${l.recuo ? "pl-4 text-text-muted" : ""}`}>{l.rotulo}</td>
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
      </Secao>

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
          Curva geral: vale nas fases de maturidade sem crescimento próprio (ou para todas, se as fases estiverem desligadas). A virada em
          R$ 4,8 mi de receita em 12 meses é o limite do Simples Nacional.
        </p>
      </Secao>

      <Secao
        titulo="Fases de maturidade: churn e crescimento"
        ajuda="A fase é definida pelo número de clientes pagando mensalidade no mês anterior. O churn vale nos aniversários de contrato que caem dentro da fase (o cliente só sai na renovação). Crescimento vazio = usa a curva geral acima."
      >
        <label className="mb-3 flex items-center gap-2 text-[12.5px]">
          <input
            type="checkbox"
            checked={p.maturidade.ativo}
            onChange={(e) => mudar((d) => void (d.maturidade.ativo = e.target.checked))}
          />
          usar churn e crescimento por fase de maturidade
          {!p.maturidade.ativo && (
            <span className="text-text-faint">(desligado: vale a renovação geral de {pct(p.renovacao_anual_pct, 0)} das premissas do cenário)</span>
          )}
        </label>
        {p.maturidade.ativo && (
          <>
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-border text-left text-[11px] text-text-muted">
                  <th className="py-2">Fase</th>
                  <th className="text-right">A partir de (clientes pagando)</th>
                  <th className="text-right">Churn na renovação (ano)</th>
                  <th className="text-right">Equivale ao mês</th>
                  <th className="text-right">Crescimento ao mês</th>
                  <th className="text-right">Entra em</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {p.maturidade.fases.map((f, i) => {
                  const entrada = r.meses.find((m) => m.faseMaturidade === f.nome)?.mes;
                  const mensal = 1 - Math.pow(Math.max(0, 1 - f.churn_renovacao), 1 / 12);
                  return (
                    <tr key={i} className="border-b border-border-soft">
                      <td className="py-1.5">
                        <input
                          className="input !py-1.5 w-36"
                          value={f.nome}
                          onChange={(e) => mudar((d) => void (d.maturidade.fases[i].nome = e.target.value))}
                        />
                      </td>
                      <td className="text-right">
                        <CampoNumero
                          valor={f.a_partir_clientes}
                          onChange={(v) => mudar((d) => void (d.maturidade.fases[i].a_partir_clientes = Math.max(0, v)))}
                          largura="w-20"
                        />
                      </td>
                      <td className="text-right">
                        <CampoPct valor={f.churn_renovacao} onChange={(v) => mudar((d) => void (d.maturidade.fases[i].churn_renovacao = v))} />
                      </td>
                      <td className="text-right tabular-nums text-text-muted">{pct(mensal, 2)}</td>
                      <td className="text-right">
                        <CampoPctOpcional
                          valor={f.crescimento_mes}
                          vazio="curva"
                          onChange={(v) => mudar((d) => void (d.maturidade.fases[i].crescimento_mes = v))}
                        />
                      </td>
                      <td className="text-right text-text-muted">{entrada ? rotuloMes(entrada) : "não chega"}</td>
                      <td className="text-right">
                        <button className="text-xs text-danger" onClick={() => mudar((d) => void d.maturidade.fases.splice(i, 1))}>
                          remover
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-2 flex gap-4">
              <button
                className="text-xs font-medium text-primary-deep"
                onClick={() =>
                  mudar((d) => {
                    const ult = d.maturidade.fases[d.maturidade.fases.length - 1];
                    d.maturidade.fases.push({
                      nome: "Nova fase",
                      a_partir_clientes: (ult?.a_partir_clientes ?? 0) + 50,
                      churn_renovacao: ult?.churn_renovacao ?? 0.1,
                      crescimento_mes: null,
                    });
                  })
                }
              >
                + fase
              </button>
              <button
                className="text-xs text-text-muted"
                onClick={() => mudar((d) => void (d.maturidade.fases = structuredClone(MATURIDADE_PADRAO.fases)))}
              >
                voltar aos valores de referência
              </button>
            </div>
            <p className="mt-2 text-[11px] text-text-faint">
              Churn: piso da faixa da matriz de benchmarks SaaS brasileiros por estágio (5%, 2,5%, 1% e 0,5% ao mês), convertido para o
              ano e aplicado só no aniversário do contrato. Crescimento por fase vazio = curva geral; a mesma matriz dá as faixas
              (Validação 5–10%, Operação 10–20%, Tração 5–15%, Escala 3–8% ao mês). Limites por número de clientes: premissa provisória
              da TFO, a confirmar.
            </p>
          </>
        )}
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
            Referência: o mercado brasileiro de consultoria em gestão cresce 3,8% ao ano (Mordor Intelligence, 2025–2031). 8 consultorias
            simultâneas = 256 h/mês das duas sócias. Acima da capacidade, a consultoria passa a ser do franqueado e não entra como receita
            da TFO.
          </p>
        </Secao>
      )}

      <Secao
        titulo="Consultores licenciados"
        ajuda="Toda assinatura direta é vendida e implantada por um consultor licenciado. A consultoria dele não é receita da TFO: a TFO recebe a taxa de franquia, o royalty sobre a consultoria dele, a implantação e a mensalidade, e paga a comissão sobre a mensalidade (2.1.5.3)."
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={p.canal.ativo} onChange={(e) => mudar((d) => void (d.canal.ativo = e.target.checked))} />
            assinatura direta só pelo consultor
          </label>
          {p.canal.ativo && (
            <>
              <label className="flex items-center gap-2">
                Taxa de franquia
                <CampoNumero valor={p.canal.taxa_franquia} onChange={(v) => mudar((d) => void (d.canal.taxa_franquia = v))} prefixo="R$" largura="w-24" />
                em
                <CampoNumero valor={p.canal.parcelas_taxa} onChange={(v) => mudar((d) => void (d.canal.parcelas_taxa = Math.max(1, v)))} largura="w-12" />
                parcela(s)
              </label>
              <label className="flex items-center gap-2">
                Royalty sobre a consultoria dele
                <CampoPct valor={p.canal.royalty_pct} onChange={(v) => mudar((d) => void (d.canal.royalty_pct = v))} />
              </label>
              <label className="flex items-center gap-2">
                Cada consultor atende
                <CampoNumero valor={p.canal.consultorias_por_consultor} onChange={(v) => mudar((d) => void (d.canal.consultorias_por_consultor = Math.max(1, v)))} largura="w-12" />
                consultorias ao mesmo tempo
              </label>
              <label className="flex items-center gap-2">
                Entra
                <CampoNumero valor={p.canal.antecedencia_meses} onChange={(v) => mudar((d) => void (d.canal.antecedencia_meses = Math.max(0, v)))} largura="w-12" />
                meses antes de ser preciso
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={p.canal.repasse_projeto_compartilhado}
                  onChange={(e) => mudar((d) => void (d.canal.repasse_projeto_compartilhado = e.target.checked))}
                />
                no projeto acompanhado, o consultor recebe 1/3 da consultoria (sem a implantação)
              </label>
              <div className="flex flex-wrap items-center gap-2">
                Comissão sobre a mensalidade, pela carteira ativa do consultor:
                {p.canal.comissao_faixas.map((f, i) => (
                  <span key={i} className="flex items-center gap-1">
                    {i === 0 ? "até" : `de ${p.canal.comissao_faixas[i - 1].ate + 1} a`}
                    {i < p.canal.comissao_faixas.length - 1 ? (
                      <CampoNumero valor={f.ate} onChange={(v) => mudar((d) => void (d.canal.comissao_faixas[i].ate = v))} largura="w-12" />
                    ) : (
                      <span>mais</span>
                    )}
                    clientes:
                    <CampoPct valor={f.pct} onChange={(v) => mudar((d) => void (d.canal.comissao_faixas[i].pct = v))} largura="w-16" />
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
        <p className="mt-2 text-[11px] text-text-faint">
          Entrada = contrato e taxa; depois 15 dias de treinamento e 3 meses acompanhando um projeto da TFO; só então ele atende sozinho. Um novo
          consultor entra quando as consultorias dos atuais passam da capacidade deles. A consultoria do consultor usa o mesmo valor-hora da
          TFO, sem a implantação, que o cliente paga à TFO.
        </p>
      </Secao>

      <Secao
        titulo="Closer"
        ajuda="O closer é contratado quando a consultoria passa da parte combinada do tempo das sócias. As linhas marcadas com o gatilho do closer (salário em 2.1.4 e comissões em 2.1.5.2) só começam nesse mês."
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={p.closer.automatico} onChange={(e) => mudar((d) => void (d.closer.automatico = e.target.checked))} />
            contratar o closer pelo tempo das sócias
          </label>
          {p.closer.automatico && (
            <>
              <label className="flex items-center gap-2">
                quando a consultoria passar de
                <CampoPct valor={p.closer.tempo_pct} onChange={(v) => mudar((d) => void (d.closer.tempo_pct = v))} />
                do tempo
              </label>
              <label className="flex items-center gap-2">
                Horas das sócias por mês
                <CampoNumero valor={p.closer.horas_mes_socias} onChange={(v) => mudar((d) => void (d.closer.horas_mes_socias = v))} largura="w-16" sufixo="h" />
              </label>
            </>
          )}
        </div>
      </Secao>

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

    </div>
  );
}
