import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const fmtR$ = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 });

type Cotacao = {
  rubrica_id: string;
  rfq_codigo: string | null;
  rubrica_curta: string | null;
  fornecedor: string;
  valor: number | null;
  periodicidade: "total" | "mensal";
  status: "proposta" | "em_analise" | "declinou" | "sem_proposta" | "nao_contratar";
  observacao: string | null;
  ordem: number;
};

export default async function CotacoesProgramaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const admin = createAdminClient();

  const [{ data: programa }, { data: linhas }, { data: cotacoesRaw }] = await Promise.all([
    supabase.from("programas_investimento").select("id, nome").eq("id", id).single(),
    supabase.from("programa_linhas_previstas").select("rubrica_id, valor").eq("programa_id", id),
    admin
      .from("rubrica_cotacoes")
      .select("rubrica_id, rfq_codigo, rubrica_curta, fornecedor, valor, periodicidade, status, observacao, ordem")
      .eq("programa_id", id),
  ]);

  if (!programa) {
    return (
      <div>
        <p className="text-[13px] text-text-muted">Programa não encontrado.</p>
        <Link href="/fomento" className="text-[12.5px] text-primary-deep">
          ← Voltar pra Fomento
        </Link>
      </div>
    );
  }

  const cotacoes = (cotacoesRaw ?? []) as Cotacao[];

  // Teto por rúbrica = soma das linhas previstas daquela rúbrica (orçamento aprovado).
  const tetoPorRubrica = new Map<string, number>();
  for (const l of (linhas ?? []) as { rubrica_id: string | null; valor: number | string | null }[]) {
    if (!l.rubrica_id) continue;
    tetoPorRubrica.set(l.rubrica_id, (tetoPorRubrica.get(l.rubrica_id) ?? 0) + Number(l.valor ?? 0));
  }

  // Colunas de fornecedor, na ordem definida nos dados.
  const fornecedorOrdem = new Map<string, number>();
  for (const c of cotacoes) {
    if (!fornecedorOrdem.has(c.fornecedor)) fornecedorOrdem.set(c.fornecedor, c.ordem);
    else fornecedorOrdem.set(c.fornecedor, Math.min(fornecedorOrdem.get(c.fornecedor)!, c.ordem));
  }
  const fornecedores = [...fornecedorOrdem.entries()].sort((a, b) => a[1] - b[1]).map(([f]) => f);

  // Agrupa por rúbrica (uma linha da tabela por rúbrica).
  const porRubrica = new Map<string, Cotacao[]>();
  for (const c of cotacoes) {
    const arr = porRubrica.get(c.rubrica_id);
    if (arr) arr.push(c);
    else porRubrica.set(c.rubrica_id, [c]);
  }
  const rubricas = [...porRubrica.entries()]
    .map(([rubrica_id, itens]) => ({
      rubrica_id,
      codigo: itens[0]?.rfq_codigo ?? "",
      curta: itens[0]?.rubrica_curta ?? "",
      teto: tetoPorRubrica.get(rubrica_id) ?? 0,
      itens,
    }))
    // Rúbricas sem código RFQ (ex.: remanejada) vão para o fim.
    .sort((a, b) => (a.codigo || "￿").localeCompare(b.codigo || "￿"));

  const temCotacao = cotacoes.length > 0;

  return (
    <div>
      <div className="mb-2">
        <Link href="/fomento" className="text-[12.5px] text-text-muted">
          ← Fomento &amp; Investimento
        </Link>
      </div>
      <div className="mb-5">
        <h1 className="font-heading text-[22px] font-semibold">Comparativo de cotações — {programa.nome}</h1>
        <p className="mt-1 max-w-2xl text-[13px] text-text-muted">
          Preço de cada fornecedor por rúbrica, frente ao teto do orçamento aprovado (FAPES). O menor preço dentro do
          teto fica em destaque. Modelo de alocação mensal não é comparável ao teto total.
        </p>
      </div>

      {!temCotacao ? (
        <p className="text-[13px] text-text-muted">Nenhuma cotação registrada para este programa ainda.</p>
      ) : (
        <>
          <div className="-mx-1 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2 pr-3 font-heading font-semibold">Rúbrica</th>
                  <th className="py-2 pr-3 font-heading font-semibold whitespace-nowrap">Teto FAPES</th>
                  {fornecedores.map((f) => (
                    <th key={f} className="py-2 pr-3 font-heading font-semibold whitespace-nowrap">
                      {f}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rubricas.map((r) => {
                  const porFornecedor = new Map(r.itens.map((c) => [c.fornecedor, c]));
                  const naoContratar = r.itens.length > 0 && r.itens.every((c) => c.status === "nao_contratar");
                  const comparaveis = r.itens.filter(
                    (c) => c.status === "proposta" && c.periodicidade === "total" && c.valor != null && c.valor <= r.teto,
                  );
                  const menor = comparaveis.length ? Math.min(...comparaveis.map((c) => c.valor as number)) : null;
                  return (
                    <tr key={r.rubrica_id} className="border-b border-border-soft align-top">
                      <td className="py-2.5 pr-3">
                        <span className="text-text-faint">{r.codigo}</span>{" "}
                        <span className="font-medium">{r.curta}</span>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-text-muted">{fmtR$(r.teto)}</td>
                      {naoContratar ? (
                        <td className="py-2.5 pr-3 text-text-faint italic" colSpan={fornecedores.length}>
                          não vamos contratar — verba mantida no total do orçamento
                        </td>
                      ) : (
                        fornecedores.map((f) => (
                          <td key={f} className="py-2.5 pr-3 whitespace-nowrap">
                            <Celula cot={porFornecedor.get(f)} teto={r.teto} ehMenor={menor != null && porFornecedor.get(f)?.valor === menor} />
                          </td>
                        ))
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border align-top">
                  <td className="py-2.5 pr-3 font-semibold">Total dos tetos (rúbricas desta tela)</td>
                  <td className="py-2.5 pr-3 whitespace-nowrap font-semibold">
                    {fmtR$(rubricas.reduce((s, r) => s + r.teto, 0))}
                  </td>
                  <td className="py-2.5 pr-3 text-text-faint" colSpan={fornecedores.length}>
                    soma dos tetos acima — compare com o que você está contratando
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <Legenda />
        </>
      )}
    </div>
  );
}

function Celula({ cot, teto, ehMenor }: { cot: Cotacao | undefined; teto: number; ehMenor: boolean }) {
  if (!cot) return <span className="text-text-faint">—</span>;
  if (cot.status === "sem_proposta") return <span className="text-text-faint">—</span>;
  if (cot.status === "declinou") return <span className="text-text-faint">declinou</span>;
  if (cot.status === "em_analise") return <span className="italic text-text-faint">em análise</span>;

  // status === "proposta"
  if (cot.valor == null) return <span className="text-text-faint">—</span>;

  if (cot.periodicidade === "mensal") {
    return (
      <span className="text-text-muted" title={cot.observacao ?? "Modelo mensal — não comparável ao teto total."}>
        {fmtR$(cot.valor)}/mês <span aria-hidden>⛔</span>
      </span>
    );
  }

  if (cot.valor > teto) {
    return (
      <span className="text-danger">
        {fmtR$(cot.valor)} <span aria-hidden>🔴</span>
      </span>
    );
  }
  if (cot.valor === teto) {
    return (
      <span className="text-warning" title="No teto do orçamento.">
        {fmtR$(cot.valor)} <span aria-hidden>🟡</span> <span className="text-[11px]">no teto</span>
      </span>
    );
  }
  // dentro do teto
  return (
    <span className={ehMenor ? "font-semibold text-success" : "text-success"}>
      {fmtR$(cot.valor)} <span aria-hidden>✅</span>
    </span>
  );
}

function Legenda() {
  const itens: [string, string][] = [
    ["✅", "dentro do teto (o menor em destaque)"],
    ["🟡", "no teto"],
    ["🔴", "acima do teto"],
    ["⛔", "modelo mensal — não comparável"],
    ["—", "sem proposta"],
  ];
  return (
    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-text-muted">
      {itens.map(([s, t]) => (
        <span key={t}>
          <span aria-hidden>{s}</span> {t}
        </span>
      ))}
    </div>
  );
}
