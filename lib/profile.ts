/** Cuestionario del perfil de la clienta (datos para su plan personalizado). */

export type Field = {
  id: string;
  label: string;
  /**
   * No hay `select` a propósito: ninguna pregunta se contesta con una lista
   * cerrada. Una lista solo recoge lo que a nosotros se nos ocurrió poner, y
   * «Activa» o «3-4» no le dicen a nadie lo que hace falta para cuadrar una
   * pauta. Escribiendo, la clienta cuenta lo que de verdad cambia su plan: que
   * trabaja a turnos, que solo tiene dos mancuernas de 5 kg, que el brócoli le
   * sienta mal. Las que ya habían contestado conservan su respuesta de antes
   * («Perder grasa», «Casa»…), porque sigue siendo texto.
   */
  type: "number" | "text" | "textarea" | "date";
  hint?: string;
  /**
   * Respuesta de ejemplo que se ve dentro del hueco, en gris, hasta que
   * escribe. No es el enunciado repetido: es el nivel de detalle que
   * esperamos. Sin un ejemplo delante, a «¿Dónde entrenas?» se contesta
   * «casa»; con uno, se contesta con el material que hay en esa casa.
   */
  ejemplo?: string;
  /** Alto del cuadro de texto. Por omisión, dos líneas. */
  filas?: number;
  /** Tope de caracteres. Por omisión, 1.000. */
  limite?: number;
  /** Apartado bajo el que se agrupa en el formulario y en la ficha. */
  grupo?: Grupo;
  /**
   * No se le reclama si la deja en blanco.
   *
   * Son las dos de la báscula: el peso sale de sus revisiones y el objetivo en
   * kilos no le hace falta a nadie para cuadrar una pauta. Reclamar un dato
   * que hemos marcado como opcional es la forma más rápida de que deje de
   * hacer caso al aviso.
   */
  opcional?: boolean;
};

/**
 * Los apartados del cuestionario, en el orden en que se preguntan.
 *
 * El cuestionario pasó de 16 a 27 preguntas para poder cuadrar una pauta de
 * alimentación sin inventarse nada. Veintisiete casillas seguidas son un muro
 * y la gente lo abandona a la mitad; repartidas en seis apartados con su
 * título, se contestan. Solo tres son obligatorias (fecha de nacimiento,
 * altura y objetivo): quien solo quiera entregar lo mínimo sigue pudiendo.
 */
export const GRUPOS = [
  "Sobre ti",
  "Tu día a día",
  "Entrenamiento",
  "Tu alimentación",
  "Salud",
  "Lo que no te he preguntado",
] as const;
export type Grupo = (typeof GRUPOS)[number];

export const PROFILE_FIELDS: Field[] = [
  // ─── Sobre ti ────────────────────────────────────────────────────────────
  {
    id: "fecha_nacimiento",
    label: "Fecha de nacimiento",
    type: "date",
    grupo: "Sobre ti",
    hint: "Con la fecha exacta tu coach puede ajustar mejor tu plan que con la edad a secas.",
  },
  { id: "altura", label: "Altura (cm)", type: "number", grupo: "Sobre ti", ejemplo: "165" },
  {
    id: "peso_actual", label: "Peso actual (kg) — opcional", type: "number", grupo: "Sobre ti", ejemplo: "68", opcional: true,
    hint: "No es obligatorio. Si prefieres no pesarte, tu plan se hace igual con medidas y fotos.",
  },
  { id: "peso_objetivo", label: "Peso objetivo (kg) — opcional", type: "number", grupo: "Sobre ti", ejemplo: "62", opcional: true },
  {
    id: "objetivo", label: "Objetivo principal", type: "textarea", grupo: "Sobre ti", filas: 3,
    hint: "Con tus palabras y sin resumir: qué quieres conseguir, para cuándo y por qué. No hay respuestas mejores ni peores.",
    ejemplo: "Quitarme la grasa de la barriga y llegar a junio sintiéndome bien con la ropa de verano.",
  },

  // ─── Tu día a día ────────────────────────────────────────────────────────
  {
    id: "nivel_actividad", label: "¿Cómo de activo es tu día?", type: "textarea", grupo: "Tu día a día", filas: 2,
    hint: "Cuéntame el día en vez de ponerle una etiqueta: de aquí sale cuánto tienes que comer.",
    ejemplo: "Sentada en la oficina de 9 a 18 y saco al perro media hora.",
  },
  { id: "pasos_dia", label: "Pasos diarios de media", type: "number", grupo: "Tu día a día", ejemplo: "6500" },
  {
    id: "trabajo", label: "¿Cómo es tu trabajo?", type: "textarea", grupo: "Tu día a día", filas: 2,
    hint: "Quien trabaja a turnos no come a las mismas horas, y eso cambia el reparto del día.",
    ejemplo: "Enfermera a turnos: mañana, tarde y dos noches al mes.",
  },
  {
    id: "sueno_horas", label: "¿Cuánto y cómo duermes?", type: "textarea", grupo: "Tu día a día", filas: 2,
    hint: "Las horas y también si duermes del tirón o no.",
    ejemplo: "Unas 6 h: me acuesto a la 1 y me despierto dos veces.",
  },

  // ─── Entrenamiento ───────────────────────────────────────────────────────
  {
    id: "dias_entreno", label: "Días y hora a la que puedes entrenar", type: "textarea", grupo: "Entrenamiento", filas: 2,
    hint: "Los días que puedes de verdad, a qué hora y cuánto rato. La hora importa: no se come igual antes de entrenar a las 7 que a las 21.",
    ejemplo: "3: lunes, miércoles y viernes a las 7, una hora.",
  },
  {
    id: "lugar_entreno", label: "¿Dónde entrenas y con qué material?", type: "textarea", grupo: "Entrenamiento", filas: 2,
    hint: "El material es lo que decide tus ejercicios. Dime lo que tienes aunque te parezca poco.",
    ejemplo: "En casa: dos mancuernas de 5 kg y una banda. Sin barra.",
  },
  {
    id: "experiencia", label: "Experiencia entrenando", type: "textarea", grupo: "Entrenamiento", filas: 2,
    hint: "Cuánto tiempo llevas, qué has hecho y qué ejercicios te suenan o no.",
    ejemplo: "Dos años de gimnasio hace cinco; parada desde entonces.",
  },
  {
    id: "lesiones", label: "Lesiones o limitaciones", type: "textarea", grupo: "Entrenamiento",
    hint: "Si no tienes ninguna, escribe «ninguna»: así sé que lo has leído y no que se te ha pasado.",
    ejemplo: "Hernia en L5-S1: no puedo hacer peso muerto.",
  },

  // ─── Tu alimentación ─────────────────────────────────────────────────────
  {
    id: "comidas_dia", label: "Comidas al día que prefieres", type: "text", grupo: "Tu alimentación",
    ejemplo: "4, con merienda por la tarde",
  },
  {
    id: "horario_comidas", label: "¿A qué horas comes de verdad?", type: "text", grupo: "Tu alimentación",
    hint: "Las de verdad, no las ideales.",
    ejemplo: "A las 10, a las 15:30 y a las 22",
  },
  {
    id: "tipo_dieta", label: "¿Comes de todo?", type: "textarea", grupo: "Tu alimentación", filas: 2,
    hint: "Si sigues alguna pauta dime cuál y desde cuándo. Si hay algo que no comes por gusto, por religión o por salud, también.",
    ejemplo: "Como de todo menos cerdo; el fin de semana, pescado.",
  },
  {
    id: "alimentos_base", label: "Alimentos que te gustan y comerías cada semana", type: "textarea", grupo: "Tu alimentación", filas: 3,
    hint: "Esto es lo que más cambia tu pauta. Un plan hecho con lo que ya te gusta se cumple; uno hecho con lo que «deberías» comer, no.",
    ejemplo: "Pollo, huevos, salmón, arroz, patata, yogur griego, plátano, brócoli, tomate y almendras.",
  },
  {
    id: "alimentos_evitar", label: "Alimentos que no te gustan o quieres evitar", type: "textarea", grupo: "Tu alimentación",
    ejemplo: "No soporto el pescado azul ni las setas.",
  },
  {
    id: "alergias", label: "Alergias o intolerancias", type: "textarea", grupo: "Tu alimentación",
    hint: "Si no tienes ninguna, escribe «ninguna»: así sé que lo has leído y no que se te ha pasado.",
    ejemplo: "Intolerante a la lactosa; alérgica a los frutos secos.",
  },
  {
    id: "comidas_fuera", label: "¿Cuántas veces comes fuera de casa a la semana?", type: "text", grupo: "Tu alimentación",
    ejemplo: "2: el martes y el sábado",
  },
  {
    id: "cocina_tiempo", label: "¿Cuánto tiempo tienes para cocinar?", type: "text", grupo: "Tu alimentación",
    ejemplo: "15 min; el domingo cocino tandas",
  },
  { id: "agua_dia", label: "Agua al día (litros aprox.)", type: "number", grupo: "Tu alimentación", ejemplo: "2" },
  {
    id: "alcohol", label: "¿Bebes alcohol?", type: "text", grupo: "Tu alimentación",
    ejemplo: "Dos cervezas el sábado, nada más",
  },
  {
    id: "suplementos", label: "Suplementos que tomas ahora", type: "textarea", grupo: "Tu alimentación",
    hint: "Proteína, creatina, vitaminas, hierro… y la dosis si la sabes.",
    ejemplo: "Creatina 5 g al día y vitamina D 1.000 UI.",
  },
  {
    id: "dietas_antes", label: "¿Qué has probado antes y qué pasó?", type: "textarea", grupo: "Tu alimentación", filas: 3,
    hint: "Saber qué no te funcionó evita que te lo vuelva a mandar.",
    ejemplo: "Hice keto tres meses: perdí 7 kg y los recuperé todos. Con el ayuno acababa picando.",
  },

  // ─── Salud ───────────────────────────────────────────────────────────────
  {
    id: "ciclo", label: "Ciclo menstrual", type: "textarea", grupo: "Salud", filas: 2,
    hint: "Cada cuánto te viene y cómo lo llevas. Si tomas anticonceptivos, si no te viene o si estás en la menopausia, dímelo también.",
    ejemplo: "Regular, 28 días. Los dos primeros, con mucho dolor.",
  },

  /*
   * El cajón grande, y a propósito el último.
   *
   * Un cuestionario con casillas solo recoge lo que a uno se le ocurrió
   * preguntar. Lo que de verdad cambia un plan —que la cena le sienta mal, que
   * no tiene hambre hasta las doce, que trabaja a turnos— no cabe en ninguna
   * casilla porque nadie pensó en ella. Aquí se escribe sin tope práctico:
   * cuatro mil caracteres son unas seiscientas palabras.
   */
  {
    id: "notas",
    label: "Cuéntame todo lo que necesito saber y no te he preguntado",
    type: "textarea",
    grupo: "Lo que no te he preguntado",
    filas: 8,
    limite: 4000,
    hint:
      "Escribe con toda la libertad del mundo y sin prisa: si hay algún alimento que te sienta mal, "
      + "si no tienes hambre por la mañana o te entra de noche, si hay un ejercicio que no soportas, "
      + "si estás pasando una mala racha… Cuanto más me cuentes, más fino va tu plan. Puedes volver a "
      + "editarlo cuando quieras.",
  },
];


export type Questionnaire = Record<string, string>;

/** Campos mínimos para poder ENVIAR el cuestionario (y arrancar el ciclo de
 * avisos del plan). Usado en cliente (habilitar el botón) y servidor (validar).
 *
 * Los pesos NO son obligatorios a propósito: hay clientas que prefieren no
 * pesarse, y deben poder enviar su cuestionario igualmente (pueden seguir su
 * progreso con medidas y fotos). */
export const REQUIRED_QUESTIONNAIRE = ["fecha_nacimiento", "altura", "objetivo"];

/**
 * ¿Están todos los campos obligatorios rellenos?
 *
 * La edad del cuestionario antiguo cuenta como fecha de nacimiento a estos
 * efectos. Si no contara, a las clientas que ya lo rellenaron se les volvería a
 * abrir el paso «Completa tu cuestionario» en su portada por un cambio nuestro,
 * como si no lo hubieran hecho nunca. En su perfil sí se les pide la fecha
 * exacta, pero sin bloquearlas.
 */
export function questionnaireComplete(q: Questionnaire): boolean {
  return REQUIRED_QUESTIONNAIRE.every((k) => {
    if ((q[k] ?? "").toString().trim() !== "") return true;
    return k === "fecha_nacimiento" && (q.edad ?? "").trim() !== "";
  });
}

/**
 * Las preguntas del cuestionario que todavía no ha contestado.
 *
 * POR QUÉ EXISTE. El cuestionario pasó de 16 a 27 preguntas, y las 52 que lo
 * habían rellenado antes se quedaron con las 11 nuevas en blanco. No era un
 * fallo: `cuestionarioPendiente` las cuenta como entregadas a propósito, para
 * no reabrirles «Completa tu cuestionario» por un cambio nuestro. El efecto
 * secundario es que nadie les dijo nunca que hubiera preguntas nuevas, así que
 * en diciembre de 2026 la más útil de todas para pautar —«alimentos que te
 * gustan»— la habían contestado 2 de 52.
 *
 * Esto es lo que hace falta para decírselo sin volver a bloquearlas.
 *
 * DOS COSAS QUE NO CUENTA:
 *
 *  · Las marcadas `opcional`. Pedir lo que hemos dicho que no hace falta es
 *    la forma más rápida de que el aviso deje de significar nada.
 *
 *  · La fecha de nacimiento de quien contestó la `edad` en el cuestionario
 *    viejo. Ya nos dijo los años; el expediente los recupera de ahí. Un aviso
 *    que reclama algo que ya contestó enseña a ignorar el aviso.
 */
export function respuestasQueFaltan(q: Questionnaire | null | undefined): Field[] {
  const r = q ?? {};
  const puesto = (k: string) => (r[k] ?? "").toString().trim() !== "";
  return PROFILE_FIELDS.filter((f) => {
    if (f.opcional || puesto(f.id)) return false;
    if (f.id === "fecha_nacimiento" && puesto("edad")) return false;
    return true;
  });
}

/**
 * ¿Le falta todavía el cuestionario?
 *
 * Dos formas de tenerlo hecho, y las dos valen: haber pulsado «Enviar
 * cuestionario» (`questionnaire_completed_at`) o tener rellenos los campos
 * obligatorios. La segunda es la de las clientas de antes, que respondieron
 * cuando no existía el botón de enviar: si no contara, se les avisaría de algo
 * que ya hicieron.
 *
 * Sin ficha (la consulta falló) se devuelve `false`: mejor no avisar que
 * avisar en falso a quien ya lo entregó.
 */
export function cuestionarioPendiente(
  p: { questionnaire?: Questionnaire | null; questionnaire_completed_at?: string | null } | null | undefined
): boolean {
  if (!p) return false;
  if ((p.questionnaire_completed_at ?? "").trim() !== "") return false;
  return !questionnaireComplete(p.questionnaire ?? {});
}

/** Fecha (YYYY-MM-DD) un mes después de `from` (por defecto, hoy). */
export function plusOneMonthISO(from: Date = new Date()): string {
  const d = new Date(from);
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * ¿Es una fecha YYYY-MM-DD que existe de verdad?
 *
 * Con comprobar solo el formato no basta: «2027-13-45» lo cumple y llega a la
 * base de datos, que lo rechaza con un error feo (500) en vez de un aviso
 * claro. Aquí se reconstruye la fecha y se comprueba que Javascript no la haya
 * corrido de día.
 */
export function isValidDateISO(v: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/** Duración del servicio contratado. Hoy todos son de doce meses. */
export const SERVICE_MONTHS = 12;

/**
 * Fecha (YYYY-MM-DD) en que vence el servicio: doce meses desde el alta.
 *
 * `setMonth` con desbordamiento hace lo correcto para nosotros: un alta el 31
 * de agosto vencería el 31 de agosto siguiente; y en los meses cortos (31 de
 * enero → 31 de febrero) Javascript lo pasa al 2 o 3 de marzo, un día de más
 * que nunca perjudica a la clienta.
 */
export function serviceEndISO(from: Date | string = new Date()): string {
  const d = typeof from === "string" ? new Date(from + "T12:00:00Z") : new Date(from);
  d.setMonth(d.getMonth() + SERVICE_MONTHS);
  return d.toISOString().slice(0, 10);
}

/**
 * ¿Hay que ponerle vencimiento nuevo al dar de alta a esta clienta?
 *
 * Sí cuando no tiene ninguno (alta nueva) o cuando el que tiene ya venció
 * (renovación de verdad). NO cuando le queda uno por delante: repetir el alta
 * de una clienta —porque falló el correo, porque se corrige el nombre— no puede
 * regalarle otros doce meses. Ya ha pasado que un alta se repite el mismo día.
 *
 * @param actual  vencimiento que ya consta, si lo hay
 * @returns la fecha nueva a guardar, o null si hay que dejar el que tiene
 */
export function nuevoVencimiento(actual: string | null | undefined, now: Date = new Date()): string | null {
  if (actual) {
    // Vale todo el día del vencimiento: se compara contra su final.
    const vigente = new Date(actual + "T23:59:59Z").getTime() > now.getTime();
    if (vigente) return null;
  }
  return serviceEndISO(now);
}

/** Info del vencimiento del servicio, para pintarlo en la ficha. */
export function serviceEndInfo(date: string | null | undefined): { text: string; urgent: boolean; days: number | null } {
  if (!date) return { text: "Sin fecha de vencimiento", urgent: false, days: null };
  const days = Math.ceil((new Date(date + "T00:00:00").getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: `Servicio vencido hace ${-days} d`, urgent: true, days };
  if (days === 0) return { text: "Vence hoy", urgent: true, days };
  if (days <= 60) return { text: `Vence en ${days} día${days > 1 ? "s" : ""}`, urgent: days <= 30, days };
  const meses = Math.round(days / 30);
  return { text: `Quedan ${meses} meses`, urgent: false, days };
}

/** Info de renovación del plan (se renueva mensualmente). */
export function renewalInfo(date: string | null): { text: string; urgent: boolean; days: number | null } {
  if (!date) return { text: "Sin fecha de renovación", urgent: false, days: null };
  const days = Math.ceil((new Date(date + "T00:00:00").getTime() - Date.now()) / 86400000);
  if (days < 0) return { text: `Renovación vencida (${-days} d)`, urgent: true, days };
  if (days === 0) return { text: "¡Renueva hoy!", urgent: true, days };
  return { text: `Renueva en ${days} día${days > 1 ? "s" : ""}`, urgent: days <= 5, days };
}

/** Limpia el cuestionario quedándose solo con campos conocidos (string). */
/**
 * Campos que ya no se preguntan pero que NO se borran de lo ya guardado.
 *
 * El cuestionario pedía «Edad» y ahora pide la fecha de nacimiento, que es
 * exacta y no caduca. De una edad no se puede deducir la fecha, así que la de
 * las clientas que ya respondieron se conserva: si se cayera del saneado, la
 * primera vez que cualquiera de ellas guardase su perfil ese dato desaparecería
 * sin que nadie se enterara.
 */
const CAMPOS_HEREDADOS = ["edad"];

export function sanitizeQuestionnaire(input: unknown): Questionnaire {
  const out: Questionnaire = {};
  if (input && typeof input === "object") {
    const datos = input as Record<string, unknown>;
    const copiar = (id: string, limite = 1000) => {
      const v = datos[id];
      if (typeof v === "string") out[id] = v.slice(0, limite);
      else if (typeof v === "number") out[id] = String(v);
    };
    for (const f of PROFILE_FIELDS) copiar(f.id, f.limite ?? 1000);
    for (const id of CAMPOS_HEREDADOS) copiar(id);
  }
  return out;
}

/**
 * Edad a partir de la fecha de nacimiento (YYYY-MM-DD). Null si no hay fecha o
 * no es válida. Descuenta el año si aún no ha llegado el cumpleaños.
 */
export function edadDe(fecha: string | null | undefined): number | null {
  if (!fecha || !isValidDateISO(fecha)) return null;
  const hoy = new Date();
  const n = new Date(fecha + "T00:00:00");
  let edad = hoy.getFullYear() - n.getFullYear();
  const cumpleYa =
    hoy.getMonth() > n.getMonth() ||
    (hoy.getMonth() === n.getMonth() && hoy.getDate() >= n.getDate());
  if (!cumpleYa) edad -= 1;
  return edad >= 0 && edad < 130 ? edad : null;
}

/** Fecha de nacimiento en castellano: «14 de marzo de 1990». */
export function fechaLarga(fecha: string | null | undefined): string | null {
  if (!fecha || !isValidDateISO(fecha)) return null;
  return new Intl.DateTimeFormat("es-ES", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  }).format(new Date(fecha + "T12:00:00Z"));
}

/**
 * Margen de edad que se acepta como fecha de nacimiento.
 *
 * No es un filtro de admisión —de eso se encarga el formulario de solicitud—
 * sino un detector de erratas: al teclear la fecha es fácil dejarse el año en
 * el actual, y entonces la coach vería «0 años» en la ficha sin sospechar que
 * el dato está mal. Cualquier edad real cabe de sobra en este margen.
 */
export const EDAD_MIN = 14;
export const EDAD_MAX = 100;

/** Fechas límite (YYYY-MM-DD) para el `min`/`max` del selector de fecha. */
export function rangoNacimiento(now: Date = new Date()): { min: string; max: string } {
  const limite = (anios: number) => {
    const d = new Date(Date.UTC(now.getUTCFullYear() - anios, now.getUTCMonth(), now.getUTCDate()));
    return d.toISOString().slice(0, 10);
  };
  return { min: limite(EDAD_MAX), max: limite(EDAD_MIN) };
}

/** Mensaje de error de la fecha de nacimiento, o null si está bien (o vacía). */
export function errorNacimiento(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  if (!s) return null;
  const edad = edadDe(s);
  if (edad === null) return "Esa fecha de nacimiento no existe. Revísala.";
  if (edad < EDAD_MIN || edad > EDAD_MAX) return "Revisa la fecha de nacimiento: el año no parece correcto.";
  return null;
}
