import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import GestionarFormacion from "@/components/GestionarFormacion";
import { requireMember } from "@/lib/guard";
import { puedeGestionarClientas } from "@/lib/equipo";
import { isAdmin } from "@/lib/members";
import { cargarFormacionCompleta } from "@/lib/formacion-datos";
import { moduloOnboarding } from "@/lib/onboarding-datos";

/**
 * El panel de la formación. Solo el equipo que trabaja con las clientas.
 *
 * Quien no lo sea se va a su propia formación, no a un error: llegar aquí sin
 * permiso casi siempre es un enlace guardado, no un ataque.
 */

export const metadata: Metadata = {
  title: "Formación · panel",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function GestionarFormacionPage() {
  const email = await requireMember();
  if (!(await puedeGestionarClientas(email))) redirect("/miembros/formacion");

  const [{ modulos, videos, faltanTablas }, onboardingId] = await Promise.all([cargarFormacionCompleta(), moduloOnboarding()]);

  return (
    <>
      <AppShell admin ceo={isAdmin(email)} />
      <main className="app-main relative min-h-screen">
        <div className="container-content relative z-10 py-6 lg:py-12">
          <div className="mb-5 flex items-start gap-4">
            <div className="min-w-0 flex-1">
              <h1 className="page-title mb-1">Formación</h1>
              <p className="text-[17px] text-ink-muted">
                {videos.length} vídeo{videos.length === 1 ? "" : "s"} en {modulos.length}{" "}
                {modulos.length === 1 ? "módulo" : "módulos"}.
              </p>
            </div>
            <Link href="/miembros/formacion" className="btn-outline shrink-0 px-4 py-2 text-sm">
              Verlo como ella
            </Link>
          </div>

          {faltanTablas ? (
            <div className="card-dark !transform-none">
              <h2 className="mb-2 font-bold text-ink">Falta un paso en la base de datos</h2>
              <p className="text-[15px] leading-relaxed text-ink-muted">
                La formación necesita tres tablas que todavía no existen. Se crean ejecutando
                <code className="mx-1 rounded bg-surface-2 px-1.5 py-0.5 text-[13px]">supabase/formacion.sql</code>
                en Supabase (SQL&nbsp;Editor → New query → Run). Es un solo botón y se puede ejecutar
                más de una vez sin estropear nada.
              </p>
            </div>
          ) : (
            <GestionarFormacion modulos={modulos} videos={videos} onboardingId={onboardingId} />
          )}
        </div>
      </main>
    </>
  );
}
