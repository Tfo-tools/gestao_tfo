import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Premissa } from "@/lib/valuation";
import { PremissasEditor } from "./premissas-editor";

export const dynamic = "force-dynamic";

export default async function PremissasValuationPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = user
    ? await supabase.from("profiles").select("papel").eq("id", user.id).maybeSingle()
    : { data: null };
  if (perfil?.papel !== "socia") redirect("/");

  const { data: premissasRaw } = await supabase
    .from("valuation_premissas")
    .select("*")
    .eq("ativo", true)
    .order("grupo")
    .order("estagio")
    .order("chave");
  const premissas = ((premissasRaw ?? []) as Premissa[]).map((p) => ({ ...p, valor: Number(p.valor) }));

  return (
    <div className="flex flex-col gap-5">
      <div>
        <div className="mb-2">
          <Link href="/valuation" className="text-[12.5px] text-text-muted">
            ← Valuation
          </Link>
        </div>
        <h1 className="font-heading text-[22px] font-semibold">Premissas de mercado</h1>
        <p className="mt-1 text-[12.5px] text-text-muted">
          Os benchmarks que alimentam os métodos. Valide com fonte — número da TFO (ARR, receita) vem do plano, nunca
          daqui.
        </p>
      </div>

      <PremissasEditor premissas={premissas} />
    </div>
  );
}
