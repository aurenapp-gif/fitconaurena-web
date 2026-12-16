import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import VideoFormacion from "@/components/VideoFormacion";
import { requireMember } from "@/lib/guard";
import { puedeGestionarClientas } from "@/lib/equipo";
import { isAdmin } from "@/lib/members";
import { cargarFormacion } from "@/lib/formacion-datos";
import { videoParaVer } from "@/lib/formacion";

/**
 * Un vídeo de la formación.
 *
 * `videoParaVer` devuelve null si el vídeo no existe O si su módulo todavía
 * no se abre, y entonces esto es un 404. Es la segunda cerradura del candado:
 * sin ella, una clienta que supiera la dirección vería la semana 8 en la 1.
 */

export const metadata: Metadata = {
  title: "Formación",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

export default async function VideoPage({ params }: { params: { id: string } }) {
  const email = await requireMember();
  const admin = await puedeGestionarClientas(email);
  const f = await cargarFormacion(email);
  const encontrado = videoParaVer(f, params.id);
  if (!encontrado) notFound();

  const { modulo, video, siguiente } = encontrado;

  return (
    <>
      <AppShell admin={admin} ceo={isAdmin(email)} />
      <main className="app-main relative min-h-screen">
        <div className="container-narrow relative z-10 py-6 lg:py-12">
          <Link href="/miembros/formacion" className="mb-4 inline-flex items-center gap-1.5 text-[14px] font-semibold text-ink-muted">
            <span aria-hidden="true">←</span> Formación
          </Link>

          {video.reproductor ? (
            <VideoFormacion
              id={video.id}
              reproductor={video.reproductor}
              titulo={video.titulo}
              visto={video.visto}
            />
          ) : (
            /* El módulo está abierto pero el enlace no se reconoce: lo decimos
               en vez de dejar un hueco negro que parezca un fallo de su móvil. */
            <div className="card-dark !transform-none">
              <p className="text-[15px] font-semibold text-ink">Este vídeo todavía no se puede ver.</p>
              <p className="mt-1 text-[14px] text-ink-muted">
                El enlace no es válido. Avísame y lo arreglo.
              </p>
            </div>
          )}

          <p className="mt-6 text-[11px] font-bold uppercase tracking-[0.1em] text-ink-subtle">
            Módulo {modulo.numero} · {modulo.titulo} · vídeo {video.numero} de {modulo.videos.length}
          </p>
          <h1 className="mt-2 text-[22px] font-bold leading-tight tracking-tight text-ink">{video.titulo}</h1>

          {video.minutos && (
            <p className="mt-3">
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-bold text-ink-muted">
                {video.minutos} min
              </span>
            </p>
          )}

          {video.descripcion && (
            <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-ink-muted">{video.descripcion}</p>
          )}

          {siguiente && (
            <Link
              href={`/miembros/formacion/${siguiente.id}`}
              className="mt-8 flex items-center gap-3 rounded-[18px] bg-surface p-4 shadow-card"
            >
              <span aria-hidden="true" className="grid h-[38px] w-[62px] shrink-0 place-items-center rounded-[9px] bg-ink">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="rgb(var(--c-surface))"><path d="M8 5v14l11-7z" /></svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10px] font-bold uppercase tracking-[0.11em] text-ink-subtle">Siguiente</span>
                <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-ink">{siguiente.titulo}</span>
              </span>
              <span aria-hidden="true" className="text-[17px] font-semibold text-ink-subtle">›</span>
            </Link>
          )}
        </div>
      </main>
    </>
  );
}
