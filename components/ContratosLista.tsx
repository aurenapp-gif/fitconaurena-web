"use client";

import { useMemo, useState } from "react";
import { coincide } from "@/lib/buscar";

export type FirmaFila = {
  id: string;
  docTitle: string;
  docKind: string;
  signedAt: string;
  url?: string;
};

export type ClientaFirmas = {
  email: string;
  name: string;
  items: FirmaFila[];
};

/**
 * Los contratos firmados, con buscador.
 *
 * La página no tenía ninguno: con cuarenta y tantas clientas, encontrar el
 * anexo de una era bajar a mano hasta dar con ella. Se busca por nombre Y por
 * correo, porque hay tres «Paula» y el correo es lo único que no se repite.
 */
export default function ContratosLista({ clientas }: { clientas: ClientaFirmas[] }) {
  const [busca, setBusca] = useState("");

  const visibles = useMemo(
    () => clientas.filter((c) => coincide(busca, c.name, c.email)),
    [clientas, busca],
  );

  return (
    <>
      <div className="relative mb-4">
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar por nombre o correo…"
          aria-label="Buscar clienta"
          // Un correo escrito en el móvil con el teclado corrigiendo y
          // poniendo mayúsculas no acaba siendo el correo que se quería.
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="w-full rounded-xl border border-line bg-page pl-11 pr-4 py-3 text-sm text-ink placeholder:text-ink-subtle outline-none focus:border-brand"
        />
        <svg
          width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          aria-hidden="true"
          className="absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none text-ink-subtle"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
        </svg>
      </div>

      {busca.trim() && (
        <p className="text-xs text-ink-subtle mb-3">
          {visibles.length === 0 ? "Ninguna clienta coincide." : `${visibles.length} de ${clientas.length}`}
        </p>
      )}

      <div className="flex flex-col gap-3">
        {visibles.map((c) => (
          <div key={c.email} className="card-dark p-5 !transform-none">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
              <div className="min-w-0">
                <p className="font-bold text-ink truncate">{c.name}</p>
                <p className="text-xs text-ink-subtle truncate">{c.email}</p>
              </div>
              <span className="text-[10px] font-bold px-2 py-1 rounded-full bg-brand text-white shrink-0">
                {c.items.length} firmado{c.items.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="flex flex-col gap-2">
              {c.items.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${s.docKind === "anexo_salud" ? "bg-warn text-black" : "bg-brand text-white"}`}>
                        {s.docKind === "anexo_salud" ? "Anexo salud" : "Contrato"}
                      </span>
                      <span className="text-sm text-ink truncate">{s.docTitle}</span>
                    </div>
                    <span className="text-xs text-ink-muted">
                      Firmado el {new Date(s.signedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" })}
                    </span>
                  </div>
                  {s.url ? (
                    <a href={s.url} target="_blank" rel="noopener noreferrer" className="min-h-[40px] inline-flex items-center text-brand text-sm font-semibold shrink-0">Descargar</a>
                  ) : (
                    <span className="text-ink-subtle text-xs shrink-0">No disponible</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
