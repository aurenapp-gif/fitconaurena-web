import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import ContratosLista, { type ClientaFirmas } from "@/components/ContratosLista";
import { SESSION_COOKIE, verifySession, isAdmin } from "@/lib/members";
import { sbSelect, sbSignedUrl } from "@/lib/supabase";
import { CONTRACT_BUCKET, pegasDeFirma, type ContractSignature, type ContractTemplate } from "@/lib/contract";

export const metadata: Metadata = { title: "Contratos firmados", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Prof = { email: string; display_name: string | null };

export default async function ContratosPage() {
  const me = verifySession(cookies().get(SESSION_COOKIE)?.value);
  if (!me) redirect("/miembros/acceso");
  if (!isAdmin(me)) redirect("/miembros");

  // Firmas + nombres de clientas + plantillas, en paralelo.
  const [sigs, profiles, templates] = await Promise.all([
    sbSelect<ContractSignature>("contract_signatures", "select=*&order=signed_at.desc")
      .catch((e) => { console.error("[contratos] sigs", e); return [] as ContractSignature[]; }),
    sbSelect<Prof>("profiles", "select=email,display_name")
      .catch((e) => { console.error("[contratos] profiles", e); return [] as Prof[]; }),
    sbSelect<ContractTemplate>("contract_templates", "select=id,title,kind")
      .catch(() => [] as ContractTemplate[]),
  ]);
  const nameByEmail = new Map(profiles.map((p) => [p.email, p.display_name]));
  const tplById = new Map(templates.map((t) => [t.id, t]));

  // URL firmada de cada PDF, en paralelo. Añadimos título y tipo (contrato / anexo).
  const withUrl = await Promise.all(
    sigs.map(async (s) => ({
      ...s,
      url: s.signed_pdf_path ? await sbSignedUrl(CONTRACT_BUCKET, s.signed_pdf_path, 3600).catch(() => undefined) : undefined,
      docTitle: (s.template_id && tplById.get(s.template_id)?.title) || "Contrato",
      docKind: (s.template_id && tplById.get(s.template_id)?.kind) || "contrato",
    }))
  );

  // Agrupar por clienta (email), conservando el orden por fecha desc.
  //
  // Al listado solo le bajan los cinco campos que se pintan, no la fila entera
  // de `contract_signatures`: ahí viven la IP, el navegador y el rastro de la
  // firma, y eso no tiene por qué viajar al navegador para enseñar un botón de
  // descargar.
  //
  // Y con lo que le falta a cada contrato. Se calcula aquí, en el servidor,
  // sobre la fila entera; al navegador solo le baja la lista de pegas ya
  // escrita, no los datos de los que sale.
  const groups = new Map<string, ClientaFirmas>();
  for (const s of withUrl) {
    const fila = {
      id: s.id, docTitle: s.docTitle, docKind: s.docKind, signedAt: s.signed_at, url: s.url,
      // El anexo de salud no tiene forma de pago ni desistimiento: no se revisa.
      pegas: s.docKind === "anexo_salud" ? [] : pegasDeFirma(s),
    };
    const g = groups.get(s.member_email);
    if (g) g.items.push(fila);
    else groups.set(s.member_email, {
      email: s.member_email,
      name: nameByEmail.get(s.member_email) || s.signer_name || s.member_email,
      items: [fila],
    });
  }
  const clientas = Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name, "es"));

  return (
    <>
      <AppShell admin />
      <main className="app-main relative min-h-screen">
        <div className="container-content relative z-10 py-6 lg:py-12">
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <div>
              <span className="section-tag">Solo administración</span>
              <h1 className="section-title">Contratos firmados</h1>
              <p className="text-sm text-ink-subtle mt-1">{sigs.length} firma{sigs.length === 1 ? "" : "s"} · {clientas.length} clienta{clientas.length === 1 ? "" : "s"}</p>
            </div>
          </div>

          {clientas.length === 0 ? (
            <div className="card-dark p-6 !transform-none">
              <p className="text-sm text-ink-muted">Todavía no hay contratos firmados. En cuanto una clienta firme, aparecerá aquí su PDF para descargar.</p>
            </div>
          ) : (
            <ContratosLista clientas={clientas} />
          )}
        </div>
      </main>
    </>
  );
}
