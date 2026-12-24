"use client";

import { useEffect, useRef, useState } from "react";
import { FORMATO, alEscribir, aISO, aviso, deISO } from "@/lib/fecha-texto";

/**
 * UN HUECO DE FECHA QUE SE ESCRIBE, NO SE BUSCA EN UN CALENDARIO.
 *
 * Por fuera se comporta igual que el `<input type="date">` al que sustituye:
 * recibe y devuelve ISO (AAAA-MM-DD). Por dentro es un campo de texto normal
 * con el teclado numérico, para que poner una fecha de nacimiento no sea pasar
 * cuarenta años de ruleta en el móvil.
 *
 * MIENTRAS LA FECHA ESTÁ A MEDIAS, HACIA FUERA VA VACÍO. Si se mandara «01/0»
 * a medio escribir, lo que se guardaría sería basura; el padre solo ve una
 * fecha cuando es una fecha de verdad.
 */
export default function CampoFecha({
  value,
  onChange,
  className = "",
  wrapClassName = "",
  min,
  max,
  id,
  autoComplete,
  disabled,
  "aria-label": ariaLabel,
}: {
  /** La fecha guardada, en ISO (AAAA-MM-DD), o cadena vacía. */
  value: string;
  /** Devuelve ISO, o cadena vacía mientras no sea una fecha completa y válida. */
  onChange: (iso: string) => void;
  className?: string;
  /**
   * Para el `div` que envuelve el campo y su aviso.
   *
   * El aviso va DEBAJO, así que el campo y su texto tienen que ir juntos
   * dentro de una caja: sueltos, en una fila `flex` el aviso se colocaría al
   * lado del hueco en vez de debajo.
   */
  wrapClassName?: string;
  /** Tope inferior y superior, en ISO, solo para avisarla. */
  min?: string;
  max?: string;
  id?: string;
  autoComplete?: string;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  const [texto, setTexto] = useState(() => deISO(value));
  // Lo último que hemos mandado hacia fuera. Sirve para distinguir un cambio
  // nuestro (no hay que tocar lo que está escribiendo) de uno de fuera —que
  // carguen otra clienta, que el padre limpie el formulario—, que sí debe
  // reescribir el hueco.
  const emitido = useRef(value);

  useEffect(() => {
    if (value === emitido.current) return;
    emitido.current = value;
    setTexto(deISO(value));
  }, [value]);

  function cambiar(crudo: string) {
    const t = alEscribir(crudo);
    setTexto(t);
    const iso = aISO(t) ?? "";
    emitido.current = iso;
    onChange(iso);
  }

  const mal = aviso(texto, { min, max });

  return (
    <div className={wrapClassName}>
      <input
        id={id}
        type="text"
        // El teclado del móvil sale con las cifras, que es lo único que se
        // teclea aquí. `type="number"` no vale: se come las barras.
        inputMode="numeric"
        autoComplete={autoComplete}
        disabled={disabled}
        aria-label={ariaLabel}
        value={texto}
        onChange={(e) => cambiar(e.target.value)}
        placeholder={FORMATO}
        maxLength={10}
        aria-invalid={mal ? true : undefined}
        className={className}
      />
      {mal ? <p className="text-xs text-danger mt-1">{mal}</p> : null}
    </div>
  );
}
