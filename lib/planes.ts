/**
 * El plan de la coach, en datos — lo que quedó guardado de cuando se leían.
 *
 * AQUÍ SE LEÍAN LOS PLANES CON IA, Y YA NO.
 *
 * Los planes son archivos: un PDF, una foto de una hoja. Para poder enseñar
 * «hoy te tocan 120 g de arroz» o «sentadilla, 4×8» había que leerlos, y eso
 * se hacía mandando el archivo entero a un modelo. Cada plan nuevo era una
 * lectura que se pagaba: 18 en septiembre, 36 en octubre, 59 en noviembre, 63
 * en diciembre. Subiendo. La coach ha pedido quitarlo.
 *
 * LO QUE YA ESTÁ LEÍDO SE QUEDA. 172 planes se leyeron en su día y eso está
 * pagado: borrarlo no devuelve el dinero y sí dejaría a oscuras pantallas que
 * hoy funcionan. Este módulo lee lo guardado en `plans.estructura` y
 * `plans.contenido` y no llama a nadie.
 *
 * A PARTIR DE AHORA, UN PLAN NUEVO NO SE LEE. La clienta abre su plan y lo
 * mira, que es como funcionaba antes de todo esto y como lo quiere la coach.
 * Las pantallas ya sabían apañarse sin lectura —enseñan el archivo y la lista
 * que escribió la coach—, porque ya había planes sin leer: de las clientas
 * activas, veinte tenían su plan de alimentación sin leer y no se notaba.
 */

import { normaliza, textoDeEstructura, type Estructura } from "@/lib/plan-estructura";

export type PlanLeible = {
  id: string;
  type: string;
  file_path: string | null;
  contenido?: string | null;
  contenido_at?: string | null;
  estructura?: unknown;
};

export type PlanLeido = {
  /** El plan en datos, si en su día se pudo entender. */
  estructura: Estructura | null;
  /**
   * El mismo plan en texto. De ahí salen las calorías y la proteína que el
   * panel de la coach detecta solo; también es lo único que queda de un plan
   * cuyo desglose no se pudo entender.
   */
  texto: string | null;
};

/** Ya se intentó y de ese archivo no salió nada. */
const VACIO: PlanLeido = { estructura: null, texto: null };

/**
 * Lo que se guardó de este plan, si se llegó a leer.
 *
 * Tres respuestas, no dos: la lectura buena, `VACIO` para «se intentó y ese
 * archivo no se dejó entender» y `null` para «nunca se intentó» —que a partir
 * de ahora es lo normal, porque ya no se lee ninguno—.
 *
 * Quien la llama tiene que saber apañarse con `null`: enseñar el archivo del
 * plan y la lista que escribió la coach.
 */
export function lecturaGuardada(plan: PlanLeible): PlanLeido | null {
  const e = plan.estructura;
  if (e && typeof e === "object") {
    const tipo = plan.type === "nutricion" ? "nutricion" : "entrenamiento";
    const est = normaliza(tipo, e);
    if (est) return { estructura: est, texto: plan.contenido || textoDeEstructura(est) };
  }
  // Planes leídos antes de que existiera la estructura: al menos tienen texto.
  if (plan.contenido) return { estructura: null, texto: plan.contenido };
  // Fecha de lectura pero nada leído: se intentó y no se dejó entender.
  if (plan.contenido_at) return VACIO;
  return null;
}
