"use client";

import { useState } from "react";

/**
 * Un vídeo de la formación, con su marca de visto.
 *
 * El reproductor no se carga hasta que ella pulsa. En un móvil con datos, un
 * reproductor de Vimeo arrancando solo se come un par de megas antes de que
 * ella haya decidido si le apetece verlo.
 *
 * Al abrirlo se marca como visto. Pulsar «empezar» es la señal honesta de que
 * lo ha visto: esperar al final obligaría a hablar con Vimeo para saber dónde
 * lo dejó, y eso es un vigilante dentro de su móvil para una cuenta que solo
 * sirve para que ella sepa por dónde iba.
 *
 * Y se puede desmarcar: la lista es suya, no un expediente.
 */
export default function VideoFormacion({
  id, reproductor, titulo, visto,
}: { id: string; reproductor: string; titulo: string; visto: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [marcado, setMarcado] = useState(visto);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function marcar(ahora: boolean) {
    setGuardando(true);
    setError(null);
    // Se pinta ya y se corrige si falla: esperar a la red para tachar una
    // línea que ella acaba de ver hace que la app parezca atascada.
    setMarcado(ahora);
    try {
      const r = await fetch("/api/miembros/formacion/visto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ video_id: id, visto: ahora }),
      });
      if (!r.ok) throw new Error(String(r.status));
    } catch {
      setMarcado(!ahora);
      setError("No se ha podido guardar. Vuelve a intentarlo.");
    } finally {
      setGuardando(false);
    }
  }

  function abrir() {
    setAbierto(true);
    if (!marcado) marcar(true).catch(() => { /* ya se avisa en pantalla */ });
  }

  return (
    <>
      <div className="relative aspect-video overflow-hidden rounded-[14px] bg-ink">
        {abierto ? (
          <iframe
            className="absolute inset-0 h-full w-full"
            src={`${reproductor}&autoplay=1`}
            title={titulo}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={abrir}
            aria-label={`Reproducir: ${titulo}`}
            className="group absolute inset-0 h-full w-full"
          >
            {/* Vimeo no sirve una miniatura por dirección fija, así que se pinta
                un fondo propio en vez de pedirle nada a nadie. */}
            <span className="absolute inset-0 bg-gradient-to-br from-brand-dark to-ink" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand text-white shadow-brand-glow transition group-hover:scale-110">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </span>
          </button>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="button"
          onClick={() => marcar(!marcado)}
          disabled={guardando}
          aria-pressed={marcado}
          className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[15px] px-5 text-[14px] font-bold disabled:opacity-60 ${
            marcado ? "bg-accent text-ink" : "btn-brand"
          }`}
        >
          {marcado ? "✓ Visto" : "Marcar como visto"}
        </button>
      </div>
      {error && (
        <p role="status" className="mt-2 text-[13px] font-semibold text-danger">{error}</p>
      )}
    </>
  );
}
