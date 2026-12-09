/**
 * Leer el plan que la coach subió y convertirlo en datos.
 *
 * Los planes son archivos: un PDF, una foto de una hoja, a veces un Word. Para
 * que la app pueda enseñar «hoy te tocan 120 g de arroz» o «sentadilla, 4×8»,
 * hay que leerlos.
 *
 * Se hace UNA vez por plan y se guarda en la propia fila (`plans.estructura` y
 * `plans.contenido`). El plan no cambia: cuando la coach sube uno nuevo, es
 * una fila nueva con su propia lectura. Así nadie paga dos veces por lo mismo
 * y, sobre todo, el plan de una clienta no puede acabar en la pantalla de otra.
 *
 * Si algo falla —archivo enorme, Word, foto ilegible— se devuelve null y la
 * app sigue con el PDF de siempre. Un plan mal leído es peor que uno sin leer.
 */

import Anthropic from "@anthropic-ai/sdk";
import { waitUntil } from "@vercel/functions";
import { sbDownload, sbUpdate } from "@/lib/supabase";
import { esSinCredito, topeModelo } from "@/lib/ia";
import {
  ESQUEMA_ENTRENAMIENTO, ESQUEMA_NUTRICION,
  INSTRUCCION_ENTRENAMIENTO, INSTRUCCION_NUTRICION,
  normaliza, textoDeEstructura, type Estructura,
} from "@/lib/plan-estructura";

/**
 * Leer un plan es copiar números que una persona se va a comer o levantar. Un
 * «120» donde ponía «220» no se nota hasta que es tarde, así que aquí no se
 * ahorra en modelo.
 */
const MODELO_LECTURA = "claude-opus-5-5";

/**
 * Tope de tamaño. El archivo viaja a la API en base64, que abulta un tercio
 * más. Un plan normal pesa unos cientos de kilobytes; los que se pasan suelen
 * ser fotos sin comprimir.
 */
export const MAX_BYTES_PLAN = 8 * 1024 * 1024;

/** Lo que se guarda como mucho en texto. De sobra para un plan de un mes. */
export const MAX_CONTENIDO = 12000;

/**
 * Tope de la lectura.
 *
 * Tiene que caber, CON LO DEMÁS, dentro del minuto que da Vercel antes de
 * matar la función: al subir un plan la lectura sigue viva por detrás, y lo
 * que la precede —validar, subir el archivo al almacén, guardar la fila— ya
 * se come una parte. Con 45 s no cabía: en una semana se mataron siete
 * subidas, y al morir la función ni siquiera corre el aviso que marca el
 * plan, así que se vuelve a leer —y a pagar— en la siguiente visita.
 *
 * Medido en producción: un plan de dos páginas, 11 s; uno de quince, 19 s.
 * Con 30 s cabe de sobra el plan más largo visto y quedan otros 30 para el
 * resto. Si alguno se pasara, no se pierde: el plan queda subido y se lee la
 * primera vez que alguien lo abra.
 */
const TOPE_LECTURA_MS = 30_000;

/**
 * Si las columnas todavía no existen (falta ejecutar supabase/planes.sql),
 * guardar falla y el plan se releería en CADA pregunta, que es dinero tirado.
 * Al primer fallo se deja de intentar en esta instancia.
 */
let sePuedeGuardar = true;

export type PlanLeible = {
  id: string;
  type: string;
  file_path: string | null;
  contenido?: string | null;
  contenido_at?: string | null;
  estructura?: unknown;
};

export type PlanLeido = {
  /** El plan en datos, si se ha podido entender. */
  estructura: Estructura | null;
  /**
   * El mismo plan en texto. Se guarda en `plans.contenido` y de ahí salen las
   * calorías y la proteína que el panel de la coach detecta solo; también es
   * lo único que queda de un plan cuyo desglose no se ha podido entender.
   */
  texto: string | null;
};

const VACIO: PlanLeido = { estructura: null, texto: null };

type Formato = { clase: "pdf" } | { clase: "imagen"; medio: "image/jpeg" | "image/png" | "image/webp" | "image/gif" } | null;

/** Qué es el archivo, por su extensión. Word y demás se quedan fuera. */
function formatoDe(path: string): Formato {
  const ext = path.toLowerCase().split(".").pop() ?? "";
  if (ext === "pdf") return { clase: "pdf" };
  if (ext === "jpg" || ext === "jpeg") return { clase: "imagen", medio: "image/jpeg" };
  if (ext === "png") return { clase: "imagen", medio: "image/png" };
  if (ext === "webp") return { clase: "imagen", medio: "image/webp" };
  if (ext === "gif") return { clase: "imagen", medio: "image/gif" };
  return null;
}

/**
 * Lo ya guardado, si la lectura se hizo en su día.
 *
 * Tres respuestas, no dos: la lectura buena, `VACIO` para «ya se intentó y ese
 * archivo no se deja entender» y `null` para «nunca se ha intentado». Se
 * exporta para poder probar esa decisión, que es la que evita releer un plan
 * ilegible en cada visita.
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
  // Fecha de lectura pero nada leído: ya se intentó y ese archivo no se deja
  // entender. Volver a intentarlo da el mismo resultado, así que no se repite:
  // antes se releía entero en CADA visita suya, con lo que eso tarda y cuesta.
  if (plan.contenido_at) return VACIO;
  return null;
}

/**
 * Dejar constancia de que este archivo se intentó leer y no salió.
 *
 * Solo para los fallos que no van a cambiar por reintentar —no se entiende, es
 * demasiado grande, el modelo se negó—. Un fallo de red no se marca: ese sí
 * merece otra oportunidad.
 */
/**
 * ¿Es un fallo pasajero del que NO conviene marcar el plan?
 *
 * Sin crédito, 429 y 5xx los rechaza el servidor antes de generar nada: no se
 * pagan y se arreglan solos (recargando o esperando). Marcar el plan por uno
 * de esos obligaría a la coach a pulsar «Volver a intentarlo» en todos los
 * planes que se hubieran abierto durante la avería.
 *
 * Lo demás —un timeout, una respuesta ilegible, un fallo desconocido— sí se
 * marca: puede haberse pagado ya, y repetirlo da lo mismo.
 */
function esPasajero(err: unknown): boolean {
  if (esSinCredito(err)) return true;
  const s = (err as { status?: number })?.status;
  return s === 429 || (typeof s === "number" && s >= 500);
}

async function marcaIlegible(id: string): Promise<void> {
  if (!sePuedeGuardar) return;
  await sbUpdate("plans", `id=eq.${encodeURIComponent(id)}`, {
    contenido: null,
    contenido_at: new Date().toISOString(),
  }).catch((e) => console.error("[planes] no se pudo marcar como ilegible", e));
}

/**
 * EL PLAN LEÍDO, SIN HACER ESPERAR A LA CLIENTA.
 *
 * EL FALLO QUE ARREGLA. Las pantallas de la clienta —«Mi entreno», una comida,
 * su revisión— llamaban a `leerPlan` mientras se dibujaban. Si el plan ya
 * estaba leído no pasa nada: sale de la base al instante. Pero si NO lo
 * estaba, la pantalla se quedaba esperando una llamada al modelo de hasta
 * treinta segundos dentro de un render que Vercel corta mucho antes. Resultado
 * para ella: la pantalla no carga.
 *
 * Y no es un caso raro: la lectura se lanza al subir el plan, en segundo
 * plano, y esa lectura se ha estado muriendo por tiempo (seis veces en una
 * semana). Justo los planes que fallaron son los que dejaban la pantalla
 * colgada.
 *
 * Aquí se devuelve lo que ya está leído y, si no hay nada, se encarga la
 * lectura para la próxima visita y se sigue adelante. Las tres pantallas ya
 * saben apañarse sin ella: enseñan el PDF y la lista que escribió la coach.
 *
 * El freno contra releer sin parar sigue siendo el mismo: `contenido_at`.
 * Un plan que no se deja leer se marca y no se vuelve a intentar.
 */
export function leerPlanSinBloquear(plan: PlanLeible): PlanLeido | null {
  const ya = lecturaGuardada(plan);
  if (ya) return ya;
  const tarea = leerPlan(plan).catch((e) => {
    console.error("[planes] lectura en segundo plano", e);
    return null;
  });
  try { waitUntil(tarea); } catch { /* en local el proceso sigue vivo */ }
  return null;
}

/**
 * El plan en datos, leyéndolo la primera vez y reutilizándolo después.
 */
export async function leerPlan(plan: PlanLeible): Promise<PlanLeido> {
  const ya = lecturaGuardada(plan);
  if (ya) return ya;

  if (!plan.file_path || !process.env.ANTHROPIC_API_KEY) return VACIO;
  const formato = formatoDe(plan.file_path);
  if (!formato) return VACIO;

  const tipo = plan.type === "nutricion" ? "nutricion" : "entrenamiento";

  try {
    const bytes = await sbDownload("planes", plan.file_path);
    if (bytes.byteLength > MAX_BYTES_PLAN) {
      console.error(`[planes] ${plan.id} pesa ${bytes.byteLength} bytes, no se lee`);
      await marcaIlegible(plan.id);
      return VACIO;
    }
    const datos = Buffer.from(bytes).toString("base64");

    const adjunto: Anthropic.ContentBlockParam =
      formato.clase === "pdf"
        ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: datos } }
        : { type: "image", source: { type: "base64", media_type: formato.medio, data: datos } };

    const client = new Anthropic();
    // Con streaming: un plan largo puede tardar y pasarse del tiempo de una
    // petición normal.
    // Con tope propio: pasados los 60 s Vercel mata la función entera y el
    // catch de abajo no llega a ejecutarse, así que el plan se quedaba sin
    // marcar y volvía a releerse en la siguiente visita.
    const stream = client.messages.stream({
      model: MODELO_LECTURA,
      max_tokens: 32000,
      output_config: {
        // Esfuerzo explícito. Opus 5 venía en «alto» por defecto y el 5.5 en
        // «medio»: sin esta línea, el cambio de modelo habría bajado en
        // silencio la atención con la que se copian gramos y kilos. El 5.5
        // cuesta un 20% menos con el mismo contador de tokens, así que esto
        // es más barato a igualdad de cuidado.
        effort: "high",
        format: {
          type: "json_schema",
          schema: tipo === "nutricion" ? ESQUEMA_NUTRICION : ESQUEMA_ENTRENAMIENTO,
        },
      },
      messages: [{
        role: "user",
        content: [adjunto, { type: "text", text: tipo === "nutricion" ? INSTRUCCION_NUTRICION : INSTRUCCION_ENTRENAMIENTO }],
      }],
    }, topeModelo(TOPE_LECTURA_MS));
    const res = await stream.finalMessage();

    if (res.stop_reason === "refusal") {
      console.error(`[planes] ${plan.id}: la lectura fue rechazada`);
      await marcaIlegible(plan.id);
      return VACIO;
    }
    const crudo = res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
    if (!crudo) return VACIO;

    let bruto: unknown;
    try { bruto = JSON.parse(crudo); } catch {
      console.error(`[planes] ${plan.id}: la respuesta no era JSON`);
      return VACIO;
    }

    const estructura = normaliza(tipo, bruto);
    if (!estructura) {
      console.error(`[planes] ${plan.id}: ilegible o vacío`);
      await marcaIlegible(plan.id);
      return VACIO;
    }
    const texto = textoDeEstructura(estructura).slice(0, MAX_CONTENIDO);

    if (sePuedeGuardar) {
      await sbUpdate("plans", `id=eq.${encodeURIComponent(plan.id)}`, {
        estructura,
        contenido: texto,
        contenido_at: new Date().toISOString(),
      }).catch((e) => {
        sePuedeGuardar = false;
        console.error("[planes] no se pudo guardar la lectura; ¿falta supabase/planes.sql?", e);
      });
    }

    return { estructura, texto };
  } catch (e) {
    console.error(`[planes] no se pudo leer ${plan.id}`, e);
    /*
     * DINERO. Marcar es lo ÚNICO que frena el reintento, y antes esto no
     * marcaba: un plan que fallara por excepción se releía entero —Opus más el
     * PDF— en CADA visita suya. En los registros se ve el mismo plan intentado
     * ocho veces. Un fallo pasajero sí puede
     * reintentarse, porque ni se cobra ni se repite solo.
     */
    if (!esPasajero(e)) await marcaIlegible(plan.id);
    return VACIO;
  }
}
