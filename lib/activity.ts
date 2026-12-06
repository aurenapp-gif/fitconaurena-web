import { waitUntil } from "@vercel/functions";
import { sbInsert } from "@/lib/supabase";

/** Acciones que se registran. Lista cerrada: lo que llega del navegador se
 * valida contra ella, para que nadie pueda inventarse eventos en el historial. */
export const ACTIONS = {
  acceso: "Ha entrado en la plataforma",
  plan_abierto: "Ha abierto un plan",
  plan_descargado: "Ha descargado un plan",
  contrato_abierto: "Ha abierto el contrato",
  herramienta_abierta: "Ha usado una herramienta",
  llamada_abierta: "Ha visto su llamada estratégica",
  onboarding_visto: "Ha visto un vídeo del onboarding",
  bienvenida: "Se le ha dado la bienvenida",
  recordatorio_revision: "Se le ha recordado la revisión",
  cuestionario_actualizado: "Ha cambiado algo de su cuestionario",
  ver_como: "Ha mirado la app como una clienta",
  expedientes_exportados: "Ha exportado expedientes de clientas",
  formacion_editada: "Ha cambiado la formación",
} as const;

export type Action = keyof typeof ACTIONS;

/**
 * Las que NO puede mandar el navegador.
 *
 * «bienvenida» no es algo que haga ella: es la marca de que ya se le mandó el
 * correo de bienvenida, y por eso decide que no se vuelva a mandar. Si se
 * admitiera desde fuera, cualquiera podría apuntarla antes de tiempo y dejar
 * a una clienta sin su bienvenida.
 */
const SOLO_SERVIDOR: ReadonlySet<string> = new Set<Action>([
  "bienvenida", "recordatorio_revision", "cuestionario_actualizado",
  // Mirar la pantalla de otra persona no se apunta desde el navegador: lo
  // escribe la ruta, que es la única que ha comprobado quién eres.
  "ver_como",
  // Igual con llevarse datos de salud: el apunte vale como registro de quién
  // los sacó, y no valdría nada si cualquiera pudiera escribirlo o callarlo.
  "expedientes_exportados",
  // Y tocar la formación: lo escribe la ruta del panel, que es la única que
  // ha comprobado que quien lo pide es del equipo.
  "formacion_editada",
]);

/** ¿Es una acción que puede apuntar la propia clienta desde su navegador? */
export function isAction(v: unknown): v is Action {
  return typeof v === "string"
    && Object.prototype.hasOwnProperty.call(ACTIONS, v)
    && !SOLO_SERVIDOR.has(v);
}

/**
 * Deja constancia de una acción de la clienta.
 *
 * Nunca lanza: registrar el uso no puede tumbar la operación que lo provoca
 * (entrar, abrir un plan…). Si la tabla aún no existe o Supabase falla, se
 * pierde ese apunte y punto.
 */
export async function logActivity(memberEmail: string, action: Action, detail?: string): Promise<void> {
  /*
   * Con `waitUntil`, que si no NO SE APUNTA.
   *
   * Quien llama a esto no lo espera —y hace bien: la clienta no tiene por qué
   * aguardar a que se anote nada—. Pero en Vercel, en cuanto la respuesta sale,
   * la función se congela y la escritura a medias se aborta. En los registros
   * salían 52 abortos en dos días, de 25 personas: ese registro de uso tenía
   * agujeros justo de lo más usado. `waitUntil` mantiene viva la función hasta
   * que termina, sin hacer esperar a nadie.
   */
  const escritura = sbInsert("activity_log", {
    member_email: memberEmail,
    action,
    detail: detail?.slice(0, 120) ?? null,
  }).then(() => undefined).catch((e: unknown) => { console.error("[activity]", action, e); });
  // En local no hay plataforma que lo sostenga: ahí el proceso sigue vivo igual.
  try { waitUntil(escritura); } catch { /* vale con que siga en marcha */ }
  return escritura;
}
