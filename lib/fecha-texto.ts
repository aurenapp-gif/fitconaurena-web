/**
 * ESCRIBIR UNA FECHA A MANO, EN DD/MM/AAAA.
 *
 * Los campos de fecha eran `<input type="date">`. En el móvil eso abre la
 * ruleta del sistema: para poner una fecha de nacimiento de 1985 hay que pasar
 * cuarenta años de rueda uno a uno, y eso es lo que estaba frenando a las
 * clientas al firmar el contrato. Aquí la teclean —8 cifras y listo— y estas
 * funciones se encargan de poner las barras y de traducir a lo que guarda la
 * base de datos.
 *
 * DENTRO SIEMPRE SE GUARDA ISO (AAAA-MM-DD). Lo de DD/MM/AAAA es solo lo que
 * ella ve y teclea: la base de datos, los contratos firmados y los PDF siguen
 * recibiendo exactamente lo mismo que antes.
 */

/** Lo que ve en el hueco antes de escribir nada. */
export const FORMATO = "DD/MM/AAAA";

/** Años que se admiten. Fuera de aquí es un error de tecleo, no una fecha. */
const ANIO_MIN = 1900;
const ANIO_MAX = 2100;

/**
 * Pone las barras según va escribiendo.
 *
 * LA BARRA SOLO SE PONE SI DETRÁS VIENE ALGO. Si al escribir «01» se devolviera
 * «01/», el borrar no funcionaría: quitaría la barra, se volvería a poner sola
 * y el campo se quedaría atascado para siempre.
 */
export function alEscribir(entrada: string): string {
  const iso = deISO(entrada);
  // Pegar una fecha de otro sitio (AAAA-MM-DD) no debe salir como «19/90/0501».
  if (iso) return iso;
  const d = entrada.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** ¿Ya ha escrito las ocho cifras? */
export function completa(texto: string): boolean {
  return texto.replace(/\D/g, "").length === 8;
}

/**
 * De lo que ella teclea a lo que se guarda. `null` si todavía no es una fecha.
 *
 * EL 31 DE FEBRERO NO EXISTE, y JavaScript no lo dice: `new Date("2026-02-31")`
 * devuelve el 3 de marzo tan tranquilo. Por eso se comprueba que el día y el
 * mes sigan siendo los mismos después de construir la fecha; si no, lo que hay
 * es una errata y se rechaza en vez de guardar otro día distinto del que ella
 * ha escrito.
 */
export function aISO(texto: string): string | null {
  const d = String(texto ?? "").replace(/\D/g, "");
  if (d.length !== 8) return null;
  const dia = Number(d.slice(0, 2));
  const mes = Number(d.slice(2, 4));
  const anio = Number(d.slice(4, 8));
  if (anio < ANIO_MIN || anio > ANIO_MAX || mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  if (f.getUTCFullYear() !== anio || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== dia) return null;
  return `${String(anio).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** De lo guardado a lo que ella lee. Cadena vacía si no hay fecha. */
export function deISO(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso ?? "").trim());
  if (!m) return "";
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/**
 * Qué decirle cuando lo escrito no sale.
 *
 * Solo habla cuando ya ha terminado de teclear: avisar de «fecha no válida»
 * mientras va por «01/0» es gritarle por algo que todavía está escribiendo.
 */
export function aviso(texto: string, opts: { min?: string; max?: string } = {}): string | null {
  if (!completa(texto)) return null;
  const iso = aISO(texto);
  if (!iso) return "Esa fecha no existe. Revísala.";
  if (opts.min && iso < opts.min) return "Esa fecha es demasiado antigua.";
  if (opts.max && iso > opts.max) return "Esa fecha es demasiado reciente.";
  return null;
}
