import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { NovoPlanoForm } from "./novo-cenario-form";
import { aplicarProduto, normalizarPremissas, simularPlano } from "@/lib/plano-mestre";
import { carregarContextoPlano } from "@/lib/plano-mestre-dados";
import { brl, rotuloMesIso } from "../formato";

export default async function CenariosPage() {
  const supabase = await createClient();
  const [{ data: planos }, { regras, produto, tributos, programasAprovados, cambio }, { data: captacoes }] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, descricao, is_base, premissas, updated_at").order("created_at"),
    carregarContextoPlano(supabase),
    supabase.from("programas_investimento").select("id, nome").order("created_at"),
  ]);

  return (
    <div>
      <div className="mb-7 flex items-start justify-between gap-6">
        <div>
          <h1 className="font-heading text-[22px] font-semibold">Cenários</h1>
          <p className="mt-1 max-w-[680px] text-[13px] text-text-muted">
            Cada cenário é uma versão do plano da empresa. O cenário mostra o resultado; as vendas e os custos de cada cenário
            são planejados nas telas Vendas e Custos. O produto e as regras de custo são os mesmos para todos.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/planos/produto" className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium">
            Produto
          </Link>
          <Link href="/planos/vendas" className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium">
            Vendas
          </Link>
          <Link href="/planos/custos" className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium">
            Custos
          </Link>
          <Link href="/planos/indicadores" className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium">
            Indicadores
          </Link>
        </div>
      </div>

      <div className="mb-6">
        <NovoPlanoForm
          planos={(planos ?? []).map((p) => ({ id: p.id, nome: p.nome, is_base: p.is_base }))}
          captacoes={captacoes ?? []}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(planos ?? []).map((p) => {
          const r = simularPlano(aplicarProduto(normalizarPremissas(p.premissas), produto?.config), regras, tributos, programasAprovados, cambio);
          return (
            <Link
              key={p.id}
              href={`/planos/cenarios/${p.id}`}
              className="block rounded-xl border border-border bg-surface p-5 no-underline hover:border-primary-fill"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-[15px] font-semibold text-text">{p.nome}</h2>
                {p.is_base && <span className="rounded bg-cream px-1.5 py-0.5 text-[10px] font-semibold text-cream-deep">BASE</span>}
              </div>
              {p.descricao && <p className="mt-1 text-xs text-text-muted">{p.descricao}</p>}
              <dl className="mt-4 grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-text-muted">Necessidade de caixa</dt>
                <dd className="text-right font-semibold text-text">{r.valeCaixa < 0 ? brl(-r.valeCaixa) : "—"}</dd>
                <dt className="text-text-muted">Aportes de programas</dt>
                <dd className="text-right font-semibold text-text">{r.totalAportes > 0 ? brl(r.totalAportes) : "—"}</dd>
                <dt className="text-text-muted">Resultado positivo a partir de</dt>
                <dd className="text-right font-semibold text-text">{r.breakEven ? rotuloMesIso(r.breakEven) : "não chega"}</dd>
                <dt className="text-text-muted">Clientes no fim</dt>
                <dd className="text-right font-semibold text-text">{r.clientesFinal.toFixed(0)}</dd>
              </dl>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
