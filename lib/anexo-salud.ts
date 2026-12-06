/**
 * Lo que la clienta contestó en el anexo de salud, legible.
 *
 * El anexo se firma una vez y se guarda como PDF. Para saber si una clienta
 * tiene antecedente de TCA, está embarazada o toma medicación para el peso
 * había que descargar ese PDF y leerlo: datos que cambian por completo una
 * pauta de alimentación, escondidos detrás de dos clics y un visor.
 *
 * Aquí se sacan esas respuestas de la firma para poder enseñarlas junto al
 * cuestionario. Tres decisiones que importan:
 *
 *  · NO se copian al cuestionario. El anexo es un documento firmado: si su
 *    contenido se duplicara en un formulario editable, al primer cambio la
 *    ficha diría una cosa y el PDF firmado otra, y el que vale es el PDF.
 *    Esto solo LEE de la firma; el original no se toca.
 *  · Las declaraciones (`decl_*`, `consent_salud`) no se listan. Son
 *    obligatorias para poder firmar, así que siempre están marcadas: ocupan
 *    sitio y no dicen nada. Lo que sí se devuelve aparte es la fecha del
 *    consentimiento, que es el dato con valor.
 *  · Un «sí» del cribado se marca como aviso. Son nueve preguntas y ocho
 *    suelen ser «no»; sin destacar la que no lo es, se pasa por alto.
 *
 * Nada de esto amplía para qué se usan los datos: el consentimiento que firmó
 * (art. 9.2.a RGPD) es justo para «elaboración y seguimiento del Programa».
 */

import { ANEXO_SALUD_FIELDS } from "@/lib/contract";

export type RespuestaAnexo = {
  key: string;
  label: string;
  valor: string;
  /** Un «sí» del cribado: lo primero que hay que mirar. */
  aviso: boolean;
  /** Ocupa el ancho completo (el detalle de las afirmativas). */
  ancho: boolean;
};

export type Anexo = {
  /** Cribado y contacto de emergencia, en el orden del documento. */
  respuestas: RespuestaAnexo[];
  /** Cuántos «sí» hay en el cribado. */
  avisos: number;
  /** Lo que escribió al detallar sus «sí», si escribió algo. */
  detalle: string | null;
  /** Cuándo firmó, en ISO. Es la fecha del consentimiento de datos de salud. */
  firmadoEl: string;
};

/** Claves que no se listan: son las declaraciones y el consentimiento. */
const SIEMPRE_MARCADAS = new Set([
  "decl_veracidad", "decl_no_medico", "decl_valoracion",
  "decl_cambios", "decl_riesgo", "consent_salud",
]);

/** Claves que ya están en el cuestionario o en la cabecera de la ficha. */
const YA_ESTAN = new Set(["nombre_completo", "fecha_nacimiento"]);

function texto(v: unknown): string {
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (typeof v === "boolean") return v ? "Sí" : "No";
  return "";
}

/**
 * Las respuestas del anexo firmado, o null si esa firma no trae ninguna.
 *
 * @param values  `field_values` de la fila de `contract_signatures`
 * @param firmadoEl  `signed_at` de esa misma fila
 */
export function leerAnexo(
  values: Record<string, unknown> | null | undefined,
  firmadoEl: string,
): Anexo | null {
  if (!values || typeof values !== "object") return null;

  const respuestas: RespuestaAnexo[] = [];
  let avisos = 0;

  for (const f of ANEXO_SALUD_FIELDS) {
    if (SIEMPRE_MARCADAS.has(f.key) || YA_ESTAN.has(f.key)) continue;
    const valor = texto(values[f.key]);
    if (!valor) continue;
    // "si" es lo que guarda el formulario; se compara en minúsculas y sin
    // tilde porque por ahí han pasado "Sí", "SI" y "si".
    const llano = valor.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const aviso = f.type === "yesno" && llano === "si";
    if (aviso) avisos += 1;
    respuestas.push({
      key: f.key,
      label: f.label,
      valor: f.type === "yesno" ? (llano === "si" ? "Sí" : "No") : valor,
      aviso,
      ancho: f.type === "textarea",
    });
  }

  if (respuestas.length === 0) return null;
  const detalle = texto(values.detalle_afirmativas) || null;
  return { respuestas, avisos, detalle, firmadoEl };
}
