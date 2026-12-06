import Link from "next/link";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import { requireMember } from "@/lib/guard";
import { puedeGestionarClientas } from "@/lib/equipo";
import { isAdmin } from "@/lib/members";
import { cargarFormacion } from "@/lib/formacion-datos";
import { resumenSeccion } from "@/lib/formacion";

/**
 * La formación: todo lo que explica la coach, ordenado por secciones.
 *
 * Las secciones se abren y se cierran con `<details>`, que es HTML y no
 * javascript: funciona con la página a medio cargar y en cualquier navegador.
 * Se abre sola la primera que tiene algo por ver, que es a donde iba ella.
 *
 * Una sección que todavía no le toca sale cerrada y SIN enlaces: la dirección
 * del vídeo no llega al navegador. Lo decide `montarFormacion`.
 */

export const metadata: Metadata = {
  title: "Formación",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function FormacionPage() {
  const email = await requireMember();
  const admin = await puedeGestionarClientas(email);
  const f = await cargarFormacion(email);

  // La primera que tiene algo por ver. Si todo está visto, ninguna.
  const abrirPorDefecto = f.secciones.find((s) => s.abierta && s.vistos < s.videos.length)?.id;

  return (
    <>
      <AppShell admin={admin} ceo={isAdmin(email)} />
      <main className="app-main relative min-h-screen">
        <div className="container-content relative z-10 py-6 lg:py-12">
          <div className="flex items-start gap-4 mb-5">
            <div className="min-w-0 flex-1">
              <h1 className="page-title mb-1">Formación</h1>
              <p className="text-[17px] text-ink-muted">Todo lo que te explico, ordenado por temas.</p>
            </div>
            {admin && (
              <Link href="/miembros/formacion/gestionar" className="btn-outline text-sm px-4 py-2 shrink-0">
                Gestionar
              </Link>
            )}
          </div>

          {f.faltanTablas ? (
            <div className="card-dark !transform-none">
              <h2 className="font-bold text-ink mb-2">Falta un paso en la base de datos</h2>
              <p className="text-[15px] text-ink-muted leading-relaxed">
                La formación necesita tres tablas que todavía no existen. Se crean ejecutando
                <code className="mx-1 rounded bg-surface-2 px-1.5 py-0.5 text-[13px]">supabase/formacion.sql</code>
                en Supabase (SQL&nbsp;Editor → New query → Run). Hasta entonces esta pantalla no puede enseñar nada.
              </p>
            </div>
          ) : f.secciones.length === 0 ? (
            <div className="card-dark !transform-none">
              <p className="text-[15px] text-ink-muted leading-relaxed">
                Todavía no hay vídeos. Cuando los suba, aparecerán aquí por temas.
              </p>
            </div>
          ) : (
            <>
              {f.total > 0 && (
                <div className="card-dark !transform-none mb-4">
                  <div className="flex items-baseline gap-2">
                    <strong className="text-[22px] font-bold tracking-tight text-ink">
                      {f.vistos} de {f.total}
                    </strong>
                    <span className="text-[13px] font-semibold text-ink-muted">
                      vídeo{f.total === 1 ? "" : "s"} visto{f.vistos === 1 ? "" : "s"}
                    </span>
                    <span className="ml-auto rounded-full bg-brand-soft px-2.5 py-1 text-[12px] font-bold text-brand-dark">
                      {f.pct} %
                    </span>
                  </div>
                  <div className="mt-3 h-[7px] overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${f.pct}%` }} />
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-3">
                {f.secciones.map((s) => (
                  <details
                    key={s.id}
                    open={s.id === abrirPorDefecto}
                    className={`overflow-hidden rounded-[var(--r-card)] bg-surface shadow-card ${s.abierta ? "" : "opacity-60"}`}
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                      <span
                        className={`grid h-7 w-7 shrink-0 place-items-center rounded-[9px] text-[12px] font-bold ${
                          s.abierta && s.vistos === s.videos.length && s.videos.length > 0
                            ? "bg-accent text-ink"
                            : "bg-accent-soft text-accent-ink"
                        }`}
                      >
                        {s.abierta && s.vistos === s.videos.length && s.videos.length > 0 ? "✓" : s.numero}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] font-bold leading-snug text-ink">{s.titulo}</span>
                        <span className="block text-[12px] font-semibold text-ink-subtle">{resumenSeccion(s)}</span>
                      </span>
                      {!s.abierta && <span aria-hidden="true" className="text-[15px]">🔒</span>}
                    </summary>

                    {s.descripcion && (
                      <p className="border-t border-line px-4 pt-3 text-[14px] leading-relaxed text-ink-muted">
                        {s.descripcion}
                      </p>
                    )}

                    {s.abierta ? (
                      s.videos.length === 0 ? (
                        <p className="border-t border-line px-4 py-3 text-[14px] text-ink-subtle">
                          Esta sección todavía está vacía.
                        </p>
                      ) : (
                        <ul className="border-t border-line px-4 py-1">
                          {s.videos.map((v) => (
                            <li key={v.id} className="border-b border-line/60 last:border-b-0">
                              <Link
                                href={`/miembros/formacion/${v.id}`}
                                className="flex items-center gap-3 py-3 min-h-[44px]"
                              >
                                <span
                                  aria-hidden="true"
                                  className={`grid h-[38px] w-[62px] shrink-0 place-items-center rounded-[9px] ${
                                    v.visto ? "bg-ink-muted" : "bg-ink"
                                  }`}
                                >
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="rgb(var(--c-surface))">
                                    <path d="M8 5v14l11-7z" />
                                  </svg>
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-[13px] font-semibold leading-snug text-ink">{v.titulo}</span>
                                  {v.minutos && (
                                    <span className="block text-[11px] font-semibold text-ink-subtle">{v.minutos} min</span>
                                  )}
                                </span>
                                {v.visto ? (
                                  <span
                                    className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-bold text-ink"
                                    aria-label="Visto"
                                  >
                                    ✓
                                  </span>
                                ) : (
                                  <span
                                    aria-hidden="true"
                                    className="h-5 w-5 shrink-0 rounded-full ring-[1.6px] ring-inset ring-line-strong"
                                  />
                                )}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )
                    ) : (
                      <p className="border-t border-line px-4 py-3 text-[14px] text-ink-muted">
                        {s.seAbreEnLaSemana
                          ? `Se abre en la semana ${s.seAbreEnLaSemana}. Vas por la ${f.semana}.`
                          : "Todavía no está disponible."}
                      </p>
                    )}
                  </details>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
}
