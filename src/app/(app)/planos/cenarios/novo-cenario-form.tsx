"use client";

import { useActionState, useState } from "react";
import { criarPlano, type AcaoEstado } from "../actions";

const inicial: AcaoEstado = { error: null };

export function NovoPlanoForm({
  planos,
  captacoes = [],
}: {
  planos: { id: string; nome: string; is_base: boolean }[];
  captacoes?: { id: string; nome: string }[];
}) {
  const [aberto, setAberto] = useState(false);
  const [estado, acao, pendente] = useActionState(criarPlano, inicial);

  if (!aberto) {
    return (
      <button onClick={() => setAberto(true)} className="rounded-lg bg-wine-deep px-4 py-2.5 text-sm font-medium text-white">
        + Novo plano ou versão
      </button>
    );
  }

  return (
    <div className="max-w-[560px] rounded-xl border border-primary-fill bg-surface p-6">
      <h2 className="mb-4 font-heading text-sm font-semibold">Novo plano ou versão</h2>
      <form action={acao} className="flex flex-col gap-3.5">
        <div>
          <label className="mb-1.5 block text-[11.5px] font-medium text-text-muted">Nome</label>
          <input name="nome" required className="input" placeholder="Ex.: WOW Batch 36 — R$ 300 mil" />
        </div>
        <div>
          <label className="mb-1.5 block text-[11.5px] font-medium text-text-muted">Descrição</label>
          <input name="descricao" className="input" placeholder="O que muda nesta versão" />
        </div>
        <div>
          <label className="mb-1.5 block text-[11.5px] font-medium text-text-muted">Copiar premissas de</label>
          <select name="duplicar_de" className="input" defaultValue={planos.find((p) => p.is_base)?.id ?? ""}>
            <option value="">Premissas de partida</option>
            {planos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
                {p.is_base ? " (base)" : ""}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-text-faint">As regras de custo são as mesmas para todos os planos; a versão copia só as premissas.</p>
        </div>
        <div>
          <label className="mb-1.5 block text-[11.5px] font-medium text-text-muted">Associar a uma captação</label>
          <select name="programa_id" className="input" defaultValue="">
            <option value="">Nenhuma (só copiar)</option>
            {captacoes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
          <p className="mt-1 text-[11px] text-text-faint">
            Aplica as regras cadastradas em Captações: parcelas no caixa, conversão do mútuo, horizonte, linhas de evolução e crescimento
            com o programa.
          </p>
        </div>
        {estado.error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{estado.error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={pendente} className="rounded-lg bg-wine-deep px-4 py-2 text-sm font-medium text-white">
            {pendente ? "Criando…" : "Criar"}
          </button>
          <button type="button" onClick={() => setAberto(false)} className="rounded-lg border border-border px-4 py-2 text-sm">
            Cancelar
          </button>
        </div>
      </form>
    </div>
  );
}
