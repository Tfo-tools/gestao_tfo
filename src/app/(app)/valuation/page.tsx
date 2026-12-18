import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { criarRodada } from "./actions";
import { RodadaAcoes } from "./rodada-acoes";
import { ESTAGIOS, ROTULO_ESTAGIO, type EstagioValuation } from "@/lib/valuation";

export const dynamic = "force-dynamic";

function formatBRL(v: number | null) {
  if (v == null) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
function formatData(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

type RodadaLinha = {
  id: string;
  titulo: string;
  estagio: EstagioValuation;
  data_referencia: string;
  faixa_min: number | null;
  faixa_max: number | null;
  valor_sintetico: number | null;
  status: string;
};

export default async function ValuationPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = user
    ? await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle()
    : { data: null };
  if (perfil?.papel !== "socia") redirect("/");

  const { data } = await supabase
    .from("valuation_rodadas")
    .select("id, titulo, estagio, data_referencia, faixa_min, faixa_max, valor_sintetico, status")
    .order("data_referencia", { ascending: false });
  const rodadas = (data ?? []) as RodadaLinha[];

  const hoje = new Date().toISOString().slice(0, 10);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="font-heading text-[22px] font-semibold">Valuation</h1>
        <p className="mt-1 max-w-3xl text-[13px] text-text-muted">
          Valuation da empresa por estágio. Cada rodada guarda o estágio, o método usado e as premissas de mercado —
          número da TFO (ARR, receita) vem do plano, nunca estimado. Você pode criar uma rodada por método e nomear cada
          uma por ele (ex: &ldquo;WOW — Mútuo Conversível&rdquo;).
        </p>
      </div>

      {/* Nova rodada */}
      <form action={criarRodada} className="flex flex-wrap items-end gap-3 rounded-xl border border-border bg-surface p-4">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1">
          <span className="text-[11px] font-medium text-text-muted">Título</span>
          <input name="titulo" required placeholder="Ex: Valuation Pre-Seed — dez/2026" className="input" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-text-muted">Estágio</span>
          <select name="estagio" defaultValue="pre_seed" className="input w-[200px]">
            {ESTAGIOS.map((e) => (
              <option key={e.valor} value={e.valor}>
                {e.rotulo}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-medium text-text-muted">Data de referência</span>
          <input name="data_referencia" type="date" defaultValue={hoje} className="input w-[160px]" />
        </label>
        <button type="submit" className="rounded-lg bg-wine-deep px-4 py-2.5 text-[13px] font-medium text-white">
          + Nova rodada
        </button>
      </form>

      {/* Lista */}
      {rodadas.length === 0 ? (
        <p className="text-[13px] text-text-faint">Nenhuma rodada de valuation ainda. Crie a primeira acima.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {rodadas.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3 hover:border-primary-fill"
            >
              <Link href={`/valuation/${r.id}`} className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-semibold">{r.titulo}</span>
                  <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10.5px] font-medium text-primary-deep">
                    {ROTULO_ESTAGIO[r.estagio] ?? r.estagio}
                  </span>
                  {r.status === "final" && (
                    <span className="rounded-full bg-success-soft px-2 py-0.5 text-[10.5px] font-medium text-success">final</span>
                  )}
                </div>
                <div className="mt-0.5 text-[11.5px] text-text-faint">{formatData(r.data_referencia)}</div>
              </Link>
              <div className="flex items-center gap-4">
                <Link href={`/valuation/${r.id}`} className="text-right">
                  {r.faixa_min == null ? (
                    <span className="text-[11.5px] text-text-faint">sem métodos ainda</span>
                  ) : r.faixa_min === r.faixa_max ? (
                    <div className="font-mono text-[15px] font-bold text-primary-deep">{formatBRL(r.faixa_min)}</div>
                  ) : (
                    <>
                      <div className="font-mono text-[15px] font-bold text-primary-deep">
                        {formatBRL(r.faixa_min)} – {formatBRL(r.faixa_max)}
                      </div>
                      <div className="text-[11px] text-text-faint">faixa entre métodos</div>
                    </>
                  )}
                </Link>
                <RodadaAcoes id={r.id} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
