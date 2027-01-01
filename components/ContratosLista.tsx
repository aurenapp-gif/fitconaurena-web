"use client";

import { useMemo, useState } from "react";
import { coincide } from "@/lib/buscar";

export type FirmaFila = {
  id: string;
  docTitle: string;
  docKind: string;
  signedAt: string;
  url?: string;
  /** Lo que le falta a ese contrato firmado. Vacío = no se le ve ninguna pega. */
  pegas?: string[];
};

export type ClientaFirmas = {
  email: string;
  name: string;
  items: FirmaFila[];
};

/**
 * Los contratos firmados, con buscador y con lo que le falta a cada uno.
 *
 * El buscador: la página no tenía ninguno y, con cuarenta y tantas clientas,
 * encontrar el anexo de una era bajar a mano hasta dar con ella. Se busca por
 * nombre Y por correo, porque hay tres «Paula» y el correo no se repite.
 *
 * LAS PEGAS. Un contrato firmado puede estar firmado y no servir: sin forma de
 * pago marcada no dice cómo se cobra, y sin la petición expresa de inicio la
 * clienta conserva los catorce días para pedir el 100 %. Eso pasaba en los 42
 * firmados hasta enero de 2027 y no se veía en ninguna parte. Ahora se ve aquí,
 * que es donde se miran los contratos.
 */
export default function ContratosLista({ clientas }: { clientas: ClientaFirmas[] }) {
  const [busca, setBusca] = useState("");
  const [soloConPegas, setSoloConPegas] = useState(false);

  const conPegas = useMemo(
    () => clientas.filter((c) => c.items.some((s) => s.pegas?.length)).length,
    [clientas],
  );

  const visibles = useMemo(
    () => clientas
      .filter((c) => coincide(busca, c.name, c.email))
      .filter((c) => !soloConPegas || c.items.some((s) => s.pegas?.length)),
    [clientas, busca, soloConPegas],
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

      {conPegas > 0 && (
        <button
          type="button"
          onClick={() => setSoloConPegas((v) => !v)}
          aria-pressed={soloConPegas}
          className={`w-full text-left rounded-xl border px-4 py-3 mb-4 transition-colors ${
            soloConPegas ? "border-warn bg-warn-soft" : "border-line bg-page hover:border-warn/50"
          }`}
        >
          <span className="block text-sm font-bold text-ink">
            {conPegas} clienta{conPegas === 1 ? "" : "s"} con algo que revisar en su contrato
          </span>
          <span className="block text-xs text-ink-muted mt-0.5">
            Los contratos firmados antes de enero de 2027 no recogían la forma de pago ni la condición de
            consumidora: el PDF traía las casillas y la app no las marcaba. No es que se haya roto nada ahora,
            es que hasta ahora no se veía.
          </span>
          <span className="block text-xs text-ink-subtle mt-1.5">
            {soloConPegas ? "Viendo solo esas. Toca para ver todas." : "Toca para ver solo esas."}
          </span>
        </button>
      )}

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
                <div key={s.id} className={`rounded-lg border px-4 py-2.5 ${s.pegas?.length ? "border-warn/50 bg-warn-soft/30" : "border-line"}`}>
                  <div className="flex items-center justify-between gap-3">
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
                  {!!s.pegas?.length && (
                    <ul className="mt-2 flex flex-col gap-1">
                      {s.pegas.map((p) => (
                        <li key={p} className="text-xs text-warn flex gap-2">
                          <span aria-hidden="true">·</span>
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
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
