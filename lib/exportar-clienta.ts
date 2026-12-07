/**
 * El expediente de una clienta, ordenado, para poder hacerle la pauta.
 *
 * La petición era «exportar todos los datos ordenados de cada clienta, anexo
 * de salud y lo que rellenaron en su perfil, para dárselo como base de datos a
 * la IA». Esto es eso, con cuatro decisiones que conviene conocer:
 *
 *  · VA ETIQUETADO, NO EN CRUDO. Un volcado de la base de datos dice
 *    `{"cribado_tca":"si"}`. Eso obliga a quien lo lea a adivinar qué
 *    significa la clave, y adivinar es justo de donde salen los fallos en una
 *    pauta. Cada dato sale con la pregunta tal y como se le hizo a ella.
 *
 *  · LO JUSTO PARA PAUTAR, Y NADA MÁS. Van el nombre y apellidos (hacen falta
 *    para saber de quién es cada expediente cuando son setenta y cuatro) y el
 *    email, que es la llave con la que se vuelve a la ficha. NO van el DNI, el
 *    domicilio, su teléfono ni la firma: para cuadrar unas comidas no sirven,
 *    y un fichero que se mueve entre herramientas debe llevar lo mínimo.
 *    Tampoco va el contacto de emergencia, que son los datos de otra persona.
 *
 *  · LO QUE NO SE SABE SE DICE. Un campo vacío no se omite: se marca como no
 *    contestado. Si se omitiera, quien lea el fichero no distingue «no come
 *    gluten» de «no se lo hemos preguntado», y rellenar ese hueco a ojo es
 *    exactamente el fallo que esto viene a evitar.
 *
 *  · LOS NÚMEROS LLEVAN SU UNIDAD EN EL NOMBRE (`peso_kg`, `cintura_cm`,
 *    `agua_l`). El agua se guarda en décimas de litro y los pasos en miles:
 *    quien lea el fichero no tiene por qué saberlo, así que aquí ya sale en
 *    litros y en pasos.
 *
 * Son datos de salud (art. 9 RGPD). El consentimiento que firmó cubre
 * «elaboración y seguimiento del Programa», que es para lo que sirve esto;
 * cualquier otro uso se sale de lo que ella autorizó.
 */

import { PROFILE_FIELDS, GRUPOS, edadDe, type Questionnaire } from "@/lib/profile";
import { leerAnexo, type Anexo } from "@/lib/anexo-salud";
import { PROTEINA_G_KG, proteinaPorKg } from "@/lib/nutricion";
import { buscaPerderGrasa } from "@/lib/analisis";

export type Respuesta = { pregunta: string; respuesta: string | null };

/**
 * La banda de proteína con la que se revisa una pauta al exportarla.
 *
 * Ojo, no es lo mismo que `PROTEINA_G_KG` de lib/nutricion.ts: aquella es el
 * suelo del analizador para quien está EN DÉFICIT (1,6) y esta es la banda
 * general de planificación. Se solapan de 1,6 a 1,8, así que una pauta ahí
 * dentro cumple las dos. Entre 1,4 y 1,6 cumple esta y no la otra, y por eso
 * el expediente avisa aparte cuando la clienta busca perder grasa.
 */
export const RANGO_PROTEINA = { min: 1.4, max: 1.8 };

export type PlanFila = {
  fecha: string | null;
  titulo: string | null;
  kcal: number | null;
  proteina_g: number | null;
};

/** Una revisión quincenal, con todo lo que se le preguntó ese día. */
export type Revision = {
  fecha: string;
  peso_kg: number | null;
  cintura_cm: number | null;
  cadera_cm: number | null;
  /** Cuánto dice ella que ha cumplido el plan, en %. */
  cumplimiento_pct: number | null;
  pasos_dia: number | null;
  agua_l: number | null;
  dias_entrenados_semana: number | null;
  comidas_fuera_semana: number | null;
};

export type ExpedienteClienta = {
  clienta: {
    nombre: string | null;
    nombre_completo: string | null;
    email: string;
    /**
     * El Programa es solo para mujeres (así está escrito en el contrato), así
     * que no se le pregunta. Sale igualmente porque la ecuación con la que se
     * calcula el metabolismo basal cambia según el sexo, y quien lea esto sin
     * conocer el Programa no tiene por qué saberlo.
     */
    sexo: "mujer";
    fecha_nacimiento: string | null;
    edad: number | null;
    alta: string | null;
  };
  /** Lo primero que hace falta para cuadrar unos números. */
  basicos: {
    altura_cm: number | null;
    peso_partida_kg: number | null;
    /** De dónde sale el peso de partida: la primera revisión o el cuestionario. */
    peso_partida_origen: "primera revisión" | "cuestionario" | null;
    peso_actual_kg: number | null;
    peso_objetivo_kg: number | null;
    objetivo: string | null;
  };
  /** Lo que le has puesto tú: lo primero que le pautaste y lo de ahora. */
  plan: {
    inicial: PlanFila | null;
    actual: PlanFila | null;
    proteina_g_por_kg: number | null;
    peso_usado_kg: number | null;
    /** ¿Está entre 1,4 y 1,8 g/kg? Null si falta el dato. */
    proteina_en_rango: boolean | null;
  } | null;
  /** Peso, medidas y cumplimiento en cada revisión, de la más antigua a la de hoy. */
  seguimiento: Revision[];
  cuestionario: Record<string, Respuesta[]>;
  /** Cribado de salud del anexo firmado. Null si no lo ha firmado. */
  salud: {
    firmadoEl: string;
    avisos: number;
    respuestas: Respuesta[];
    detalle: string | null;
  } | null;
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
  checkins?: FilaCheckIn[];
  /** Pautas de nutrición, de la más reciente a la más antigua. */
  planes?: { title?: string | null; kcal?: number | null; protein_g?: number | null; created_at?: string | null }[];
};

export type FilaCheckIn = {
  created_at: string;
  weight: number | null;
  waist?: number | null;
  hips?: number | null;
  cumplimiento?: number | null;
  pasos_media?: number | null;
  /** En décimas de litro: 15 son 1,5 L. */
  agua_media?: number | null;
  dias_entreno?: number | null;
  comidas_fuera?: number | null;
};

/**
 * Respuestas del anexo que NO salen en el expediente.
 *
 * El contacto de emergencia son el nombre y el teléfono de OTRA persona, que
 * no ha firmado nada y a la que no se le va a hacer ninguna pauta. Sigue
 * estando en la ficha de la clienta, que es donde hace falta si pasa algo.
 *
 * El detalle de las afirmativas sí sale, pero una sola vez: viaja aparte en
 * `detalle` y repetirlo en la lista lo imprimía dos veces seguidas.
 */
const FUERA_DEL_EXPEDIENTE = new Set([
  "emergencia_nombre", "emergencia_telefono", "detalle_afirmativas",
]);

const vacio = (v: unknown) => typeof v !== "string" || v.trim() === "";
const num = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

function plan(p: EntradaExport["planes"] extends (infer T)[] | undefined ? T : never): PlanFila {
  return {
    fecha: p.created_at?.slice(0, 10) ?? null,
    titulo: p.title ?? null,
    kcal: p.kcal ?? null,
    proteina_g: p.protein_g ?? null,
  };
}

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
  const valores = e.anexo?.field_values ?? {};

  // De la más antigua a la de hoy: así se lee la evolución en el orden en que pasó.
  const revisiones = (e.checkins ?? [])
    .slice()
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const seguimiento: Revision[] = revisiones.map((c) => ({
    fecha: c.created_at.slice(0, 10),
    peso_kg: c.weight ?? null,
    cintura_cm: c.waist ?? null,
    cadera_cm: c.hips ?? null,
    cumplimiento_pct: c.cumplimiento ?? null,
    pasos_dia: c.pasos_media ?? null,
    agua_l: c.agua_media != null ? c.agua_media / 10 : null,
    dias_entrenados_semana: c.dias_entreno ?? null,
    comidas_fuera_semana: c.comidas_fuera ?? null,
  }));

  const conPeso = seguimiento.filter((r) => r.peso_kg !== null);
  const pesoCuestionario = num(q.peso_actual);
  const pesoPartida = conPeso[0]?.peso_kg ?? pesoCuestionario;
  const pesoActual = conPeso[conPeso.length - 1]?.peso_kg ?? pesoCuestionario;

  const planes = (e.planes ?? []).filter(Boolean);
  const actual = planes[0] ? plan(planes[0]) : null;
  const inicial = planes.length > 0 ? plan(planes[planes.length - 1]) : null;
  const gkg = proteinaPorKg(actual?.proteina_g ?? null, pesoActual);

  // Los huecos que de verdad bloquean una pauta, además de los del cuestionario.
  if (pesoPartida === null) huecos.push("Peso de partida (ni en revisiones ni en el cuestionario)");
  if (seguimiento.length === 0) huecos.push("Ninguna revisión registrada");
  else {
    if (!seguimiento.some((r) => r.cintura_cm !== null || r.cadera_cm !== null)) {
      huecos.push("Cintura y cadera sin medir en ninguna revisión");
    }
    if (!seguimiento.some((r) => r.cumplimiento_pct !== null)) {
      huecos.push("Cumplimiento del plan sin registrar en ninguna revisión");
    }
  }
  if (actual === null) huecos.push("Sin pauta de nutrición");
  else if (gkg === null) huecos.push("No se puede calcular la proteína por kilo (falta el peso o los gramos)");
  else {
    if (gkg < RANGO_PROTEINA.min || gkg > RANGO_PROTEINA.max) {
      huecos.push(`Proteína fuera de ${RANGO_PROTEINA.min}–${RANGO_PROTEINA.max} g/kg: está en ${gkg}`);
    }
    // El analizador marca como problema todo lo que baje de 1,6 en déficit.
    // Entre 1,4 y 1,6 el rango de la exportación lo da por bueno y aquel no:
    // si no se dijera, el fichero y la ficha de la clienta se contradirían.
    if (buscaPerderGrasa(texto(q.objetivo)) && gkg < PROTEINA_G_KG.minimo) {
      huecos.push(
        `Busca perder grasa con ${gkg} g/kg de proteína: el analizador pide ${PROTEINA_G_KG.minimo} en déficit`,
      );
    }
  }

  return {
    clienta: {
      nombre: e.display_name?.trim() || null,
      nombre_completo: texto(valores.nombre_completo),
      email: e.email,
      sexo: "mujer",
      fecha_nacimiento: texto(q.fecha_nacimiento) ?? texto(valores.fecha_nacimiento),
      edad: edadDe(q.fecha_nacimiento) ?? (q.edad ? Number(q.edad) || null : null),
      alta: e.created_at?.slice(0, 10) ?? null,
    },
    basicos: {
      altura_cm: num(q.altura),
      peso_partida_kg: pesoPartida,
      peso_partida_origen:
        conPeso.length > 0 ? "primera revisión" : pesoCuestionario !== null ? "cuestionario" : null,
      peso_actual_kg: pesoActual,
      peso_objetivo_kg: num(q.peso_objetivo),
      objetivo: texto(q.objetivo),
    },
    plan: actual || inicial
      ? {
          inicial,
          actual,
          proteina_g_por_kg: gkg,
          peso_usado_kg: pesoActual,
          proteina_en_rango: gkg === null ? null : gkg >= RANGO_PROTEINA.min && gkg <= RANGO_PROTEINA.max,
        }
      : null,
    seguimiento,
    cuestionario,
    salud: anexo
      ? {
          firmadoEl: anexo.firmadoEl.slice(0, 10),
          avisos: anexo.avisos,
          respuestas: anexo.respuestas
            .filter((r) => !FUERA_DEL_EXPEDIENTE.has(r.key))
            .map((r) => ({ pregunta: r.label, respuesta: r.valor })),
          detalle: anexo.detalle,
        }
      : null,
    huecos,
  };
}

const n = (v: number | null, u: string) => (v === null ? null : `${String(v).replace(".", ",")} ${u}`);

/**
 * El expediente en texto corrido.
 *
 * El JSON es para que lo lea un programa; esto es para pegarlo en una
 * conversación o leerlo de un vistazo. Sale el mismo contenido, sin claves ni
 * llaves por el medio.
 */
export function expedienteEnTexto(x: ExpedienteClienta): string {
  const l: string[] = [];
  const quien = x.clienta.nombre_completo ?? x.clienta.nombre ?? x.clienta.email;
  l.push(`# ${quien}`);
  const cabecera = [
    `mujer`,
    x.clienta.edad !== null ? `${x.clienta.edad} años` : null,
    x.clienta.fecha_nacimiento ? `nacida el ${x.clienta.fecha_nacimiento}` : null,
    x.clienta.email,
    x.clienta.alta ? `alta el ${x.clienta.alta}` : null,
  ].filter(Boolean);
  l.push(cabecera.join(" · "));
  l.push("");

  const b = x.basicos;
  l.push("## Datos básicos");
  l.push(`- Altura → ${n(b.altura_cm, "cm") ?? "(sin contestar)"}`);
  l.push(
    `- Peso de partida → ${n(b.peso_partida_kg, "kg") ?? "(no consta)"}`
    + (b.peso_partida_origen ? ` (${b.peso_partida_origen})` : ""),
  );
  l.push(`- Peso de hoy → ${n(b.peso_actual_kg, "kg") ?? "(no consta)"}`);
  l.push(`- Peso objetivo → ${n(b.peso_objetivo_kg, "kg") ?? "(sin contestar)"}`);
  l.push(`- Objetivo → ${b.objetivo ?? "(sin contestar)"}`);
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

  if (x.plan) {
    const p = x.plan;
    const linea = (f: PlanFila | null) =>
      f === null
        ? "(ninguna)"
        : `${f.titulo ?? "Sin título"}${f.fecha ? ` · ${f.fecha}` : ""}`
          + `${f.kcal ? ` · ${f.kcal} kcal` : ""}${f.proteina_g ? ` · ${f.proteina_g} g de proteína` : ""}`;
    l.push("## Lo que le has pautado");
    l.push(`- Primera pauta → ${linea(p.inicial)}`);
    l.push(`- Pauta de ahora → ${linea(p.actual)}`);
    if (p.proteina_g_por_kg !== null) {
      const dentro = p.proteina_en_rango ? "dentro" : "FUERA";
      l.push(
        `- Proteína → ${String(p.proteina_g_por_kg).replace(".", ",")} g por kilo`
        + ` (para ${n(p.peso_usado_kg, "kg")}), ${dentro} de ${String(RANGO_PROTEINA.min).replace(".", ",")}`
        + `–${String(RANGO_PROTEINA.max).replace(".", ",")}`,
      );
    } else {
      l.push("- Proteína → no se puede calcular por kilo: falta el peso o los gramos");
    }
    l.push("");
  } else {
    l.push("## Lo que le has pautado");
    l.push("Todavía no tiene ninguna pauta de nutrición.");
    l.push("");
  }

  if (x.seguimiento.length > 0) {
    l.push("## Seguimiento, revisión a revisión");
    for (const r of x.seguimiento) {
      const partes = [
        n(r.peso_kg, "kg"),
        r.cintura_cm !== null ? `cintura ${n(r.cintura_cm, "cm")}` : null,
        r.cadera_cm !== null ? `cadera ${n(r.cadera_cm, "cm")}` : null,
        r.cumplimiento_pct !== null ? `cumplió el plan al ${r.cumplimiento_pct} %` : null,
        r.pasos_dia !== null ? `${r.pasos_dia.toLocaleString("es-ES")} pasos` : null,
        n(r.agua_l, "L de agua"),
        r.dias_entrenados_semana !== null ? `${r.dias_entrenados_semana} días de entreno` : null,
        r.comidas_fuera_semana !== null ? `${r.comidas_fuera_semana} comidas fuera` : null,
      ].filter(Boolean);
      l.push(`- ${r.fecha}: ${partes.length > 0 ? partes.join(" · ") : "(no apuntó nada)"}`);
    }
    l.push("");
  } else {
    l.push("## Seguimiento, revisión a revisión");
    l.push("Ninguna revisión registrada: no hay con qué saber si va mejor o peor.");
    l.push("");
  }

  for (const [grupo, filas] of Object.entries(x.cuestionario)) {
    l.push(`## ${grupo}`);
    for (const r of filas) l.push(`- ${r.pregunta} → ${r.respuesta ?? "(sin contestar)"}`);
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
