/**
 * El expediente de una clienta, ordenado, para poder hacerle la pauta.
 *
 * La petición era «exportar todos los datos ordenados de cada clienta, anexo
 * de salud y lo que rellenaron en su perfil, para dárselo como base de datos a
 * la IA». Esto es eso, con tres decisiones que conviene conocer:
 *
 *  · VA ETIQUETADO, NO EN CRUDO. Un volcado de la base de datos dice
 *    `{"cribado_tca":"si"}`. Eso obliga a quien lo lea a adivinar qué
 *    significa la clave, y adivinar es justo de donde salen los fallos en una
 *    pauta. Cada dato sale con la pregunta tal y como se le hizo a ella.
 *
 *  · NO LLEVA DNI NI DOMICILIO. Para cuadrar unas comidas no hacen falta, y
 *    un fichero que se va a mover entre herramientas debe llevar lo justo. El
 *    nombre completo tampoco: va el nombre de pila y el email, que es la
 *    llave con la que se vuelve a la ficha.
 *
 *  · LO QUE NO SE SABE SE DICE. Un campo vacío no se omite: se marca como no
 *    contestado. Si se omitiera, quien lea el fichero no distingue «no come
 *    gluten» de «no se lo hemos preguntado», y rellenar ese hueco a ojo es
 *    exactamente el fallo que esto viene a evitar.
 *
 * Son datos de salud (art. 9 RGPD). El consentimiento que firmó cubre
 * «elaboración y seguimiento del Programa», que es para lo que sirve esto;
 * cualquier otro uso se sale de lo que ella autorizó.
 */

import { PROFILE_FIELDS, GRUPOS, edadDe, type Questionnaire } from "@/lib/profile";
import { leerAnexo, type Anexo } from "@/lib/anexo-salud";

export type Respuesta = { pregunta: string; respuesta: string | null };

export type ExpedienteClienta = {
  clienta: {
    nombre: string | null;
    email: string;
    edad: number | null;
    alta: string | null;
  };
  cuestionario: Record<string, Respuesta[]>;
  /** Cribado de salud del anexo firmado. Null si no lo ha firmado. */
  salud: {
    firmadoEl: string;
    avisos: number;
    respuestas: Respuesta[];
    detalle: string | null;
  } | null;
  /** Peso y fecha de las últimas revisiones, de más antigua a más reciente. */
  evolucion: { fecha: string; peso: number | null }[];
  /** Lo que ya tiene puesto hoy, para no contradecirlo sin querer. */
  plan_actual: { kcal: number | null; proteina_g: number | null; titulo: string | null } | null;
  /** Lo que falta por contestar. Lo primero que hay que mirar. */
  huecos: string[];
};

export type EntradaExport = {
  email: string;
  display_name?: string | null;
  created_at?: string | null;
  questionnaire?: Questionnaire | null;
  /** `field_values` y `signed_at` del anexo firmado, si lo hay. */
  anexo?: { field_values: Record<string, unknown> | null; signed_at: string } | null;
  checkins?: { created_at: string; weight: number | null }[];
  plan?: { kcal?: number | null; protein_g?: number | null; title?: string | null } | null;
};

const vacio = (v: unknown) => typeof v !== "string" || v.trim() === "";

/** El expediente de UNA clienta. */
export function expedienteDe(e: EntradaExport): ExpedienteClienta {
  const q = e.questionnaire ?? {};
  const huecos: string[] = [];

  const cuestionario: Record<string, Respuesta[]> = {};
  for (const grupo of GRUPOS) {
    const campos = PROFILE_FIELDS.filter((f) => (f.grupo ?? GRUPOS[0]) === grupo);
    if (campos.length === 0) continue;
    cuestionario[grupo] = campos.map((f) => {
      const v = q[f.id];
      if (vacio(v)) {
        huecos.push(f.label);
        return { pregunta: f.label, respuesta: null };
      }
      return { pregunta: f.label, respuesta: (v as string).trim() };
    });
  }

  const anexo: Anexo | null = e.anexo ? leerAnexo(e.anexo.field_values, e.anexo.signed_at) : null;
  if (!anexo) huecos.push("Anexo de salud sin firmar");

  const evolucion = (e.checkins ?? [])
    .filter((c) => c.weight !== null && c.weight !== undefined)
    .map((c) => ({ fecha: c.created_at.slice(0, 10), peso: c.weight }));

  return {
    clienta: {
      nombre: e.display_name?.trim() || null,
      email: e.email,
      edad: edadDe(q.fecha_nacimiento) ?? (q.edad ? Number(q.edad) || null : null),
      alta: e.created_at?.slice(0, 10) ?? null,
    },
    cuestionario,
    salud: anexo
      ? {
          firmadoEl: anexo.firmadoEl.slice(0, 10),
          avisos: anexo.avisos,
          respuestas: anexo.respuestas.map((r) => ({ pregunta: r.label, respuesta: r.valor })),
          detalle: anexo.detalle,
        }
      : null,
    evolucion,
    plan_actual: e.plan
      ? {
          kcal: e.plan.kcal ?? null,
          proteina_g: e.plan.protein_g ?? null,
          titulo: e.plan.title ?? null,
        }
      : null,
    huecos,
  };
}

/**
 * El expediente en texto corrido.
 *
 * El JSON es para que lo lea un programa; esto es para pegarlo en una
 * conversación o leerlo de un vistazo. Sale el mismo contenido, sin claves ni
 * llaves por el medio.
 */
export function expedienteEnTexto(x: ExpedienteClienta): string {
  const l: string[] = [];
  const quien = x.clienta.nombre ?? x.clienta.email;
  l.push(`# ${quien}`);
  const cabecera = [
    x.clienta.edad !== null ? `${x.clienta.edad} años` : null,
    x.clienta.alta ? `alta el ${x.clienta.alta}` : null,
  ].filter(Boolean);
  if (cabecera.length) l.push(cabecera.join(" · "));
  l.push("");

  if (x.salud) {
    l.push(`## Salud (anexo firmado el ${x.salud.firmadoEl})`);
    if (x.salud.avisos > 0) l.push(`**${x.salud.avisos} respuesta(s) afirmativas en el cribado.**`);
    for (const r of x.salud.respuestas) l.push(`- ${r.pregunta} → ${r.respuesta}`);
    if (x.salud.detalle) l.push(`- Detalle de las afirmativas: ${x.salud.detalle}`);
    l.push("");
  } else {
    l.push("## Salud");
    l.push("No ha firmado el anexo de salud: no hay cribado. No se le puede pautar a ciegas.");
    l.push("");
  }

  for (const [grupo, filas] of Object.entries(x.cuestionario)) {
    l.push(`## ${grupo}`);
    for (const r of filas) l.push(`- ${r.pregunta} → ${r.respuesta ?? "(sin contestar)"}`);
    l.push("");
  }

  if (x.evolucion.length > 0) {
    l.push("## Peso registrado");
    for (const p of x.evolucion) l.push(`- ${p.fecha}: ${p.peso} kg`);
    l.push("");
  }

  if (x.plan_actual) {
    const p = x.plan_actual;
    l.push("## Lo que tiene puesto ahora");
    l.push(`- ${p.titulo ?? "Plan sin título"}${p.kcal ? ` · ${p.kcal} kcal` : ""}${p.proteina_g ? ` · ${p.proteina_g} g de proteína` : ""}`);
    l.push("");
  }

  if (x.huecos.length > 0) {
    l.push("## Lo que NO sabemos de ella");
    l.push("No lo rellenes a ojo: pregúntaselo o déjalo fuera de la pauta.");
    for (const h of x.huecos) l.push(`- ${h}`);
    l.push("");
  }

  return l.join("\n");
}
