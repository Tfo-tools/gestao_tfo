"use client";

import { useState, useTransition } from "react";
import { horasDoPorte, type Porte, type ProdutoConfig } from "@/lib/plano-mestre";
import { salvarProduto } from "../actions";
import { CampoNumero, Secao } from "../campos";
import { brl, num } from "../formato";

export function ProdutoEditor({ id, nomeInicial, configInicial }: { id: string; nomeInicial: string; configInicial: ProdutoConfig }) {
  const [nome, setNome] = useState(nomeInicial);
  const [c, setC] = useState<ProdutoConfig>(configInicial);
  const [msg, setMsg] = useState<string | null>(null);
  const [sujo, setSujo] = useState(false);
  const [salvando, iniciar] = useTransition();

  function mudar(fn: (d: ProdutoConfig) => void) {
    setC((atual) => {
      const novo = structuredClone(atual);
      fn(novo);
      return novo;
    });
    setSujo(true);
    setMsg(null);
  }

  function salvar() {
    iniciar(async () => {
      const r = await salvarProduto(id, nome, c);
      setMsg(r.error ?? "Produto salvo. Todos os cenários já usam esta configuração.");
      if (!r.error) setSujo(false);
    });
  }

  return (
    <div className="max-w-[1100px]">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">Produto · Service as a Software</div>
          <input
            className="mt-1 w-[560px] rounded-lg border border-transparent bg-transparent px-2 py-1 font-heading text-[22px] font-semibold hover:border-border focus:border-primary-fill focus:outline-none"
            value={nome}
            onChange={(e) => {
              setNome(e.target.value);
              setSujo(true);
            }}
          />
        </div>
        <div className="flex items-center gap-3">
          {msg && <span className="text-xs text-text-muted">{msg}</span>}
          {sujo && !msg && <span className="text-xs text-cream-deep">Alterações não salvas</span>}
          <button onClick={salvar} disabled={salvando} className="rounded-lg bg-wine-deep px-5 py-2.5 text-sm font-medium text-white">
            {salvando ? "Salvando…" : "Salvar produto"}
          </button>
        </div>
      </div>

      <Secao titulo="O que vendemos" ajuda="Consultoria com implantação da metodologia e da plataforma; depois, a mensalidade da plataforma de decisão.">
        <textarea
          className="input"
          rows={3}
          value={c.descricao ?? ""}
          onChange={(e) => mudar((d) => void (d.descricao = e.target.value))}
        />
        <div className="mt-3 text-[11px] text-text-muted">Etapas da consultoria</div>
        <div className="mt-1 flex flex-col gap-1.5">
          {(c.etapas ?? []).map((e, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-5 text-right text-xs text-text-muted">{i + 1}.</span>
              <input className="input !py-1.5" value={e} onChange={(ev) => mudar((d) => void (d.etapas![i] = ev.target.value))} />
              <button className="text-xs text-danger" onClick={() => mudar((d) => void d.etapas!.splice(i, 1))}>
                remover
              </button>
            </div>
          ))}
          <button className="self-start text-xs font-medium text-primary-deep" onClick={() => mudar((d) => void (d.etapas = [...(d.etapas ?? []), ""]))}>
            + etapa
          </button>
        </div>
      </Secao>

      <Secao
        titulo="Consultoria: horas e preço"
        ajuda="Preço da consultoria = horas × valor-hora. A base já inclui 1 canal e as áreas indicadas; o resto soma horas e aumenta o prazo no mesmo ritmo."
      >
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-[12.5px]">
          <label className="flex items-center gap-2">
            Valor-hora
            <CampoNumero valor={c.valor_hora_consultoria} onChange={(v) => mudar((d) => void (d.valor_hora_consultoria = v))} prefixo="R$" />
          </label>
          <label className="flex items-center gap-2">
            Base
            <CampoNumero valor={c.horas.base} onChange={(v) => mudar((d) => void (d.horas.base = v))} largura="w-16" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Áreas na base
            <CampoNumero valor={c.horas.areas_inclusas} onChange={(v) => mudar((d) => void (d.horas.areas_inclusas = v))} largura="w-14" />
          </label>
          <label className="flex items-center gap-2">
            Canal a mais
            <CampoNumero valor={c.horas.canal_extra} onChange={(v) => mudar((d) => void (d.horas.canal_extra = v))} largura="w-14" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Por loja
            <CampoNumero valor={c.horas.por_loja} onChange={(v) => mudar((d) => void (d.horas.por_loja = v))} largura="w-14" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Lojas na base (só varejo)
            <CampoNumero
              valor={c.horas.lojas_inclusas_so_varejo}
              onChange={(v) => mudar((d) => void (d.horas.lojas_inclusas_so_varejo = v))}
              largura="w-14"
            />
          </label>
          <label className="flex items-center gap-2">
            Área a mais
            <CampoNumero valor={c.horas.area_extra} onChange={(v) => mudar((d) => void (d.horas.area_extra = v))} largura="w-14" sufixo="h" />
          </label>
          <label className="flex items-center gap-2">
            Ritmo
            <CampoNumero valor={c.horas.horas_mes} onChange={(v) => mudar((d) => void (d.horas.horas_mes = v))} largura="w-14" sufixo="h/mês" />
          </label>
        </div>
      </Secao>

      <Secao
        titulo="Portes de cliente"
        ajuda="O porte define as horas da consultoria e a mensalidade da plataforma. A mensalidade começa quando o cliente passa a planejar na plataforma, depois da implantação."
      >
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
              <th />
            </tr>
          </thead>
          <tbody>
            {c.portes.map((po, i) => {
              const horas = horasDoPorte(po, c.horas);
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
                  <td className="text-right">{num(horas / Math.max(1, c.horas.horas_mes))} meses</td>
                  <td className="text-right font-medium">{brl(horas * c.valor_hora_consultoria)}</td>
                  <td className="text-right">
                    <CampoNumero valor={po.mensalidade} onChange={(v) => set((x) => void (x.mensalidade = v))} prefixo="R$" />
                  </td>
                  <td className="pl-2 text-right">
                    {c.portes.length > 1 && (
                      <button className="text-xs text-danger" onClick={() => mudar((d) => void d.portes.splice(i, 1))}>
                        remover
                      </button>
                    )}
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
              void d.portes.push({ id: `porte-${Date.now()}`, nome: "Novo porte", canais: 0, varejo: false, lojas: 0, areas: 2, mensalidade: 800 }),
            )
          }
        >
          + porte
        </button>
        <p className="mt-3 text-[11px] text-text-faint">
          Canais: atacado, varejo e e-commerce. &quot;Canais a mais&quot; conta além do primeiro. Só varejo: as lojas acima das que a base
          inclui somam horas. Varejo junto com outro canal: conta como canal a mais, com horas por loja no lugar das horas do canal.
        </p>
      </Secao>
    </div>
  );
}
