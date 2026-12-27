"use client";

import { useMemo, useRef, useState } from "react";
import { coincide } from "@/lib/buscar";

export type OpcionClienta = { email: string; nombre: string };

/** Cuántas se enseñan de golpe. Más que esto ya no es una lista, es un scroll. */
const TOPE = 8;

/**
 * ELEGIR UNA CLIENTA ESCRIBIENDO, NO BAJANDO UN DESPLEGABLE.
 *
 * Era un `<select>` con el nombre y nada más. Con cuarenta y tantas fichas eso
 * ya es largo, pero el problema de verdad es que hay tres «Paula» y dos
 * «Cristina»: en la lista se ven iguales y no hay forma de saber cuál es cuál
 * hasta que se elige la equivocada y se le manda el plan a otra.
 *
 * Aquí se escribe —nombre o correo, indistintamente— y cada resultado enseña
 * LAS DOS COSAS. El correo es lo único que no se repite.
 *
 * HACIA FUERA DEVUELVE EL CORREO, igual que el desplegable al que sustituye:
 * quien lo usa no se entera del cambio.
 */
export default function SelectorClienta({
  clientas,
  value,
  onChange,
  placeholder = "Escribe un nombre o un correo…",
  vacio = "— Elige la clienta —",
  permiteVacio = false,
  className = "",
  "aria-label": ariaLabel,
}: {
  clientas: OpcionClienta[];
  /** El correo de la elegida, o cadena vacía. */
  value: string;
  onChange: (email: string) => void;
  placeholder?: string;
  /** Lo que se lee cuando no hay ninguna elegida. */
  vacio?: string;
  /** Si se puede dejar sin clienta (un gasto que no es de nadie). */
  permiteVacio?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  const elegida = clientas.find((c) => c.email === value) ?? null;

  const visibles = useMemo(
    () => clientas.filter((c) => coincide(texto, c.nombre, c.email)),
    [clientas, texto],
  );

  function elegir(email: string) {
    onChange(email);
    setTexto("");
    setAbierto(false);
  }

  // Ya hay una elegida: se enseña con su correo debajo, que es lo que
  // despeja la duda de cuál de las tres Paulas es.
  if (elegida) {
    return (
      <div className={`flex items-center gap-2 rounded-xl border border-line bg-page px-3 py-2 ${className}`}>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-ink truncate">{elegida.nombre || elegida.email}</p>
          {elegida.nombre ? <p className="text-xs text-ink-subtle truncate">{elegida.email}</p> : null}
        </div>
        <button
          type="button"
          onClick={() => elegir("")}
          className="text-xs font-semibold text-brand shrink-0 min-h-[32px] px-1"
        >
          Cambiar
        </button>
      </div>
    );
  }

  return (
    <div
      ref={caja}
      className={`relative ${className}`}
      // El clic en un resultado llega DESPUÉS del `blur` del campo. Si se
      // cerrara la lista al perder el foco sin mirar a dónde ha ido, se
      // cerraría antes de que el clic hiciera nada y no se elegiría a nadie.
      onBlur={(e) => {
        if (!caja.current?.contains(e.relatedTarget as Node | null)) setAbierto(false);
      }}
    >
      <input
        type="text"
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setAbierto(true); }}
        onFocus={() => setAbierto(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setAbierto(false); setTexto(""); }
          // Si solo queda una, el Enter la elige: es lo que se espera después
          // de teclear un correo entero.
          if (e.key === "Enter" && visibles.length === 1) { e.preventDefault(); elegir(visibles[0].email); }
        }}
        placeholder={texto || abierto ? placeholder : vacio}
        aria-label={ariaLabel ?? "Buscar clienta"}
        // Escribir un correo en el móvil con el teclado corrigiendo y poniendo
        // mayúsculas no acaba en el correo que se quería escribir.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoComplete="off"
        className="w-full rounded-xl border border-line bg-page px-4 py-2.5 text-sm text-ink placeholder:text-ink-subtle outline-none focus:border-brand"
      />

      {abierto && (
        <div className="absolute z-20 left-0 right-0 mt-1 max-h-64 overflow-auto rounded-xl border border-line bg-surface shadow-lg">
          {permiteVacio && (
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => elegir("")}
              className="block w-full text-left px-4 py-2.5 text-sm text-ink-muted hover:bg-surface-2">
              — Sin clienta —
            </button>
          )}
          {visibles.length === 0 ? (
            <p className="px-4 py-3 text-sm text-ink-subtle">Ninguna coincide.</p>
          ) : (
            visibles.slice(0, TOPE).map((c) => (
              <button
                key={c.email}
                type="button"
                // `onMouseDown` sin más: el `preventDefault` evita que el campo
                // pierda el foco antes de que el clic llegue al botón.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(c.email)}
                className="block w-full text-left px-4 py-2.5 hover:bg-surface-2"
              >
                <span className="block text-sm text-ink truncate">{c.nombre || c.email}</span>
                {c.nombre ? <span className="block text-xs text-ink-subtle truncate">{c.email}</span> : null}
              </button>
            ))
          )}
          {visibles.length > TOPE && (
            <p className="px-4 py-2 text-xs text-ink-subtle border-t border-line">
              y {visibles.length - TOPE} más. Escribe un poco más para afinar.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
