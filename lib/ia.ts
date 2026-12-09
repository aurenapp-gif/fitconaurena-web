/**
 * Lo que comparte el trozo de la app que habla con un modelo.
 *
 * Aquí quedaba lo común de FitAI y de las herramientas con foto. Las dos se
 * borraron en diciembre de 2026 (decisión del CEO: ninguna IA le dice a una
 * clienta qué comer), así que lo único que sigue llamando a un modelo es leer
 * un plan, y eso lo hace la coach, no ella.
 *
 * QUÉ MODELO Y POR QUÉ. Se paga por palabra leída y escrita, así que el modelo
 * se elige por lo que cuesta equivocarse.
 *
 *   · Leer un plan → Opus. Aquí se copian gramos y kilos que alguien se va a
 *     comer o levantar. Un 120 donde ponía 220 no se nota hasta que es tarde,
 *     y además se hace UNA vez por plan: es lo barato de todo esto.
 *     (El modelo concreto y su tope de tiempo viven en `planes.ts`.)
 */

/**
 * ¿Es que se ha acabado el saldo de la cuenta de Anthropic?
 *
 * Llega como un 400 corriente, así que sin mirarlo se confunde con un fallo
 * del programa. Y la diferencia importa: esto no se arregla reintentando, se
 * arregla recargando.
 */
export function esSinCredito(err: unknown): boolean {
  const e = err as { status?: number; error?: { error?: { message?: string } }; message?: string };
  const texto = e?.error?.error?.message ?? e?.message ?? "";
  return e?.status === 400 && /credit balance is too low/i.test(texto);
}

/**
 * El tope de tiempo de una llamada al modelo, para que quepa en el minuto.
 *
 * EL FALLO QUE ARREGLA. Una función de Vercel muere a los 60 segundos. Poner
 * `timeout: 30_000` parecía dejar medio minuto de margen, pero ese tope es POR
 * INTENTO y el SDK reintenta dos veces de serie: 30 + 30 + 30 = 90 segundos.
 * La función se moría antes de llegar al `catch`, así que ni se avisaba a
 * nadie ni se marcaba el plan, y a la siguiente visita se volvía a intentar
 * —y a pagar— la misma lectura. En los registros de producción quedaron seis
 * «Task timed out after 60 seconds» en /api/miembros/clientas/plan.
 *
 * Con `maxRetries: 0` el tope vuelve a ser lo que parecía: un intento y
 * punto. Un corte pasajero no se pierde: `esPasajero` evita marcar el plan
 * como ilegible, así que se reintenta solo la próxima vez que haga falta.
 */
export function topeModelo(ms: number): { timeout: number; maxRetries: number } {
  return { timeout: ms, maxRetries: 0 };
}
