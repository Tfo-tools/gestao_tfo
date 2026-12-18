import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  METODOS,
  METODOS_POR_ESTAGIO,
  ROTULO_ESTAGIO,
  type EstagioValuation,
  type MetodoValuation,
  type Premissa,
} from "@/lib/valuation";
import { PdfAcoes } from "./pdf-acoes";

export const dynamic = "force-dynamic";

function brl(v: number | null | undefined) {
  if (v == null || !Number.isFinite(v)) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
}
function pct(v: number | null) {
  return v == null ? "—" : `${(v * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}
function formatData(iso: string) {
  return new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });
}

export default async function RodadaPdfPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = user
    ? await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle()
    : { data: null };
  if (perfil?.papel !== "socia") redirect("/");

  const [{ data: rodada }, { data: metodosRaw }, { data: premissasRaw }] = await Promise.all([
    supabase.from("valuation_rodadas").select("*").eq("id", id).single(),
    supabase.from("valuation_metodos").select("metodo, valor, peso, incluir, observacoes").eq("rodada_id", id),
    supabase.from("valuation_premissas").select("*").eq("ativo", true),
  ]);

  if (!rodada) redirect("/valuation");

  const estagio = rodada.estagio as EstagioValuation;
  const metodos = ((metodosRaw ?? []) as { metodo: string; valor: number | null; peso: number | null; incluir: boolean; observacoes: string | null }[])
    .map((m) => ({ ...m, valor: m.valor == null ? null : Number(m.valor), peso: Number(m.peso ?? 1) }))
    .filter((m) => m.incluir && m.valor != null)
    .sort((a, b) => (b.valor ?? 0) - (a.valor ?? 0));
  const premissas = ((premissasRaw ?? []) as Premissa[]).map((p) => ({ ...p, valor: Number(p.valor) }));

  const papelDe = (metodo: string) =>
    (METODOS_POR_ESTAGIO[estagio] ?? []).find((m) => m.metodo === metodo)?.papel ?? "complementar";

  const premissasChave = [
    { rotulo: `Mediana pré-money (${ROTULO_ESTAGIO[estagio] ?? estagio})`, grupo: "mediana_pre_money", chave: "mediana", est: estagio, fmt: brl },
    { rotulo: "Múltiplo EV/Receita — mínimo", grupo: "multiplo_saida", chave: "ev_receita_min", est: undefined, fmt: (v: number | null) => (v == null ? "—" : `${v}×`) },
    { rotulo: "Múltiplo EV/Receita — máximo", grupo: "multiplo_saida", chave: "ev_receita_max", est: undefined, fmt: (v: number | null) => (v == null ? "—" : `${v}×`) },
    { rotulo: "Taxa de retorno-alvo — mínima", grupo: "taxa_retorno_alvo", chave: "min", est: estagio, fmt: pct },
    { rotulo: "Taxa de retorno-alvo — máxima", grupo: "taxa_retorno_alvo", chave: "max", est: estagio, fmt: pct },
  ];
  const fonteDe = (grupo: string, chave: string, est?: EstagioValuation) =>
    premissas.find((p) => p.grupo === grupo && p.chave === chave && (est ? p.estagio === est : true));

  const hoje = new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-[760px]">
      <style>{`@media print {
        body * { visibility: hidden; }
        #area-pdf, #area-pdf * { visibility: visible; }
        #area-pdf { position: absolute; left: 0; top: 0; width: 100%; padding: 0 8mm; }
        [data-nao-imprime] { display: none !important; }
        @page { margin: 14mm; }
      }`}</style>

      <PdfAcoes rodadaId={rodada.id} />

      <div id="area-pdf" className="rounded-xl border border-border bg-white p-8 text-[#111]">
        {/* Cabeçalho */}
        <div className="mb-5 border-b border-[#ddd] pb-3">
          <div className="text-[11px] uppercase tracking-wide text-[#777]">The Fashion Office · Valuation</div>
          <h1 className="mt-1 font-heading text-[22px] font-bold">{rodada.titulo}</h1>
          <div className="mt-1 text-[12px] text-[#555]">
            Estágio {ROTULO_ESTAGIO[estagio] ?? estagio} · Data de referência {formatData(rodada.data_referencia)} · Documento
            gerado em {hoje}
          </div>
        </div>

        {/* Faixa consolidada */}
        <div className="mb-6">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[#777]">Valuation (faixa consolidada)</div>
          {rodada.valor_sintetico != null ? (
            <div className="flex flex-wrap items-end gap-8">
              <div>
                <div className="text-[10.5px] text-[#777]">Valor síntese (pré-money)</div>
                <div className="font-mono text-[26px] font-bold">{brl(Number(rodada.valor_sintetico))}</div>
              </div>
              <div>
                <div className="text-[10.5px] text-[#777]">Faixa de negociação</div>
                <div className="font-mono text-[16px]">
                  {brl(Number(rodada.faixa_min))} – {brl(Number(rodada.faixa_max))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-[12px] text-[#777]">
              Nenhum método incluído ainda. Marque “incluir na faixa” nos métodos e salve antes de gerar o PDF.
            </div>
          )}
        </div>

        {/* Métodos usados */}
        <div className="mb-6">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#777]">Métodos aplicados</div>
          {metodos.length > 0 ? (
            <table className="w-full border-collapse text-[12px]">
              <thead>
                <tr className="border-b border-[#ccc] text-left text-[#555]">
                  <th className="py-1.5">Método</th>
                  <th className="py-1.5">Papel</th>
                  <th className="py-1.5 text-right">Pré-money</th>
                  <th className="py-1.5 text-right">Peso</th>
                </tr>
              </thead>
              <tbody>
                {metodos.map((m) => (
                  <tr key={m.metodo} className="border-b border-[#eee]">
                    <td className="py-1.5">{METODOS[m.metodo as MetodoValuation]?.rotulo ?? m.metodo}</td>
                    <td className="py-1.5 text-[#555]">{papelDe(m.metodo)}</td>
                    <td className="py-1.5 text-right font-mono">{brl(m.valor)}</td>
                    <td className="py-1.5 text-right font-mono">{m.peso}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-[12px] text-[#777]">Nenhum método marcado para incluir.</div>
          )}
          <div className="mt-2 text-[10.5px] text-[#888]">
            O valor síntese é a média dos métodos incluídos, ponderada pelos pesos (triangulação / Football Field).
          </div>
        </div>

        {/* Premissas com fonte */}
        <div className="mb-6">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#777]">Premissas de mercado (com fonte)</div>
          <table className="w-full border-collapse text-[12px]">
            <tbody>
              {premissasChave.map((pc) => {
                const p = fonteDe(pc.grupo, pc.chave, pc.est);
                if (!p) return null;
                return (
                  <tr key={`${pc.grupo}-${pc.chave}-${pc.est ?? ""}`} className="border-b border-[#eee] align-top">
                    <td className="py-1.5 pr-3 text-[#555]">{pc.rotulo}</td>
                    <td className="py-1.5 pr-3 font-mono whitespace-nowrap">{pc.fmt(p.valor)}</td>
                    <td className="py-1.5 text-[10.5px] text-[#888]">
                      {p.fonte ?? "—"}
                      {!p.validado ? " · a validar" : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Nota metodológica */}
        <div className="border-t border-[#ddd] pt-3 text-[10px] leading-relaxed text-[#888]">
          {estagio === "pre_seed" || estagio === "seed"
            ? "Metodologia: em estágio inicial, os métodos baseados em ativos (patrimonial) e em fluxo de caixa (DCF) têm pouca aderência, por pressuporem histórico financeiro. Adotam-se os métodos apropriados ao estágio — potencial, equipe, diluição e projeção de receita —, triangulados em uma faixa."
            : "Metodologia: com receita recorrente e tração, o valuation passa a usar métricas objetivas — múltiplos sobre a receita (ARR) e, em estágio avançado, fluxo de caixa descontado —, triangulados em uma faixa."}{" "}
          Os números da TFO (ARR, receita) vêm do plano financeiro da empresa; os benchmarks de mercado estão identificados
          acima com a respectiva fonte.
        </div>
      </div>
    </div>
  );
}
