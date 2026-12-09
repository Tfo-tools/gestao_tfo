import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { NovoPlanoForm } from "./novo-plano-form";
import { normalizarPremissas, simularPlano } from "@/lib/plano-mestre";
import { carregarRegras } from "@/lib/plano-mestre-dados";
import { brl, rotuloMesIso } from "./formato";

export default async function PlanoMestrePage() {
  const supabase = await createClient();
  const [{ data: planos }, regras] = await Promise.all([
    supabase.from("pm_planos").select("id, nome, descricao, is_base, premissas, updated_at").order("created_at"),
    carregarRegras(supabase),
  ]);

  return (
    <div>
      <div className="mb-7 flex items-start justify-between gap-6">
        <div>
          <h1 className="font-heading text-[22px] font-semibold">Plano mestre</h1>
          <p className="mt-1 max-w-[680px] text-[13px] text-text-muted">
            Um plano só da empresa: vendas, custo do serviço prestado, vendas e marketing, P&amp;D e administrativo, mês a mês. Cada
            programa (fomento, aceleradora, investimento) é uma versão deste plano, não um plano novo.
          </p>
        </div>
        <Link href="/plano-mestre/regras" className="rounded-lg border border-border bg-surface px-4 py-2.5 text-sm font-medium">
          Regras de custo
        </Link>
      </div>

      <div className="mb-6">
        <NovoPlanoForm planos={(planos ?? []).map((p) => ({ id: p.id, nome: p.nome, is_base: p.is_base }))} />
      </div>

      {(planos ?? []).length === 0 && (
        <p className="rounded-xl border border-border bg-surface p-6 text-sm text-text-muted">
          Nenhum plano ainda. Crie o primeiro: ele já vem com as premissas de partida (testes a partir de jan/2027, consultoria a R$ 400/h,
          mensalidade base de R$ 800) para você ajustar.
        </p>
      )}

      <div className="grid grid-cols-3 gap-4">
        {(planos ?? []).map((p) => {
          const r = simularPlano(normalizarPremissas(p.premissas), regras);
          return (
            <Link
              key={p.id}
              href={`/plano-mestre/${p.id}`}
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
