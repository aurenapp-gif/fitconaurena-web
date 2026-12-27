/**
 * El plan de una clienta, convertido de archivo a datos.
 *
 * Un plan llega como PDF, como foto de una hoja o como Word. Para poder
 * enseñarle «hoy te tocan 120 g de arroz» o «sentadilla, 4 series de 8», no
 * basta con tener el texto: hace falta saber qué es cada cosa.
 *
 * Aquí viven la forma de esos datos y el esquema que se le pasa a la API para
 * que devuelva exactamente eso y nada más.
 *
 * Dos reglas que gobiernan todo el fichero:
 *
 *  · NO SE INTERPRETA. Las cantidades se guardan tal y como están escritas
 *    («120 g», «1 pieza», «libre»), no como número y unidad por separado. Si
 *    el plan dice «2-3 huevos», eso es lo que se guarda. Inventarse un número
 *    exacto donde la coach dejó un rango sería cambiarle el plan a la clienta.
 *  · SI NO SE ENTIENDE, NO SE GUARDA. Un plan mal leído es peor que un plan
 *    sin leer: la clienta se comería otra cosa creyendo que es la suya. Ante
 *    la duda, `legible: false` y se usa el PDF de siempre.
 */

export type ItemComida = {
  /** Tal y como está escrito en el plan. */
  alimento: string;
  /** «120 g», «200 ml», «1 pieza», «libre». null si el plan no dice cantidad. */
  cantidad: string | null;
};

export type OpcionComida = {
  /** «Opción A», «Si entrenas por la mañana»… null si no hay alternativas. */
  etiqueta: string | null;
  items: ItemComida[];
};

export type Comida = {
  /** «Desayuno», «Media mañana», «Comida», «Merienda», «Cena». */
  nombre: string;
  /** La hora, si el plan la pone. */
  momento: string | null;
  opciones: OpcionComida[];
};

export type DiaNutricion = {
  /** «Todos los días» cuando el plan no distingue. */
  nombre: string;
  comidas: Comida[];
};

export type Ejercicio = {
  nombre: string;
  /** Número de series. null si el plan no lo dice. */
  series: number | null;
  /** «8», «8-10», «12 por pierna», «al fallo». Texto, no número. */
  repeticiones: string | null;
  /** «90 s», «2 min». */
  descanso: string | null;
  /** Indicación de la coach para ese ejercicio. */
  nota: string | null;
};

export type DiaEntrenamiento = {
  /** «Día A», «Lunes», «Sesión 1». */
  nombre: string;
  /** «Pierna», «Torso empuje». */
  foco: string | null;
  ejercicios: Ejercicio[];
};

export type EstructuraNutricion = {
  tipo: "nutricion";
  dias: DiaNutricion[];
  notas: string[];
};

export type EstructuraEntrenamiento = {
  tipo: "entrenamiento";
  dias: DiaEntrenamiento[];
  notas: string[];
};

export type Estructura = EstructuraNutricion | EstructuraEntrenamiento;

/* ------------------------------------------------------------------ *
 * AQUÍ ESTABAN LOS ESQUEMAS Y LAS INSTRUCCIONES PARA EL MODELO
 *
 * Le decían cómo pasar un PDF a datos: qué forma tenía que tener la respuesta
 * y qué mirar en el archivo. Se han quitado con la lectura por IA; ver
 * `lib/planes.ts`.
 *
 * Lo que sigue —`normaliza` y los tipos— NO sobra: es lo que comprueba la
 * estructura que quedó guardada de los planes que sí se leyeron, antes de
 * ponerla delante de una clienta.
 * ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ *
 * Validación
 * ------------------------------------------------------------------ */

const txt = (v: unknown, max = 200): string | null => {
  const s = typeof v === "string" ? v.trim() : "";
  return s ? s.slice(0, max) : null;
};
const lista = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * La estructura guardada, pasada por el filtro antes de enseñarla.
 *
 * Lo que hay en `plans.estructura` se escribió en su día leyendo el PDF con un
 * modelo, y esto es lo que acaba delante de una clienta: se comprueba
 * igualmente, cada vez que se saca de la base. Un plan vacío se trata como
 * ilegible, porque enseñar un plan sin nada dentro asusta más que enseñar el
 * PDF.
 */
export function normaliza(tipo: "nutricion" | "entrenamiento", bruto: unknown): Estructura | null {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  if (o.legible === false) return null;

  const notas = lista(o.notas).map((n) => txt(n, 600)).filter((n): n is string => !!n).slice(0, 20);

  if (tipo === "nutricion") {
    const dias: DiaNutricion[] = [];
    for (const d of lista(o.dias).slice(0, 31)) {
      const dd = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
      const comidas: Comida[] = [];
      for (const c of lista(dd.comidas).slice(0, 12)) {
        const cc = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
        const opciones: OpcionComida[] = [];
        for (const op of lista(cc.opciones).slice(0, 8)) {
          const oo = (op && typeof op === "object" ? op : {}) as Record<string, unknown>;
          const items: ItemComida[] = [];
          for (const it of lista(oo.items).slice(0, 30)) {
            const ii = (it && typeof it === "object" ? it : {}) as Record<string, unknown>;
            const alimento = txt(ii.alimento, 160);
            if (alimento) items.push({ alimento, cantidad: txt(ii.cantidad, 60) });
          }
          if (items.length) opciones.push({ etiqueta: txt(oo.etiqueta, 120), items });
        }
        const nombre = txt(cc.nombre, 80);
        if (nombre && opciones.length) comidas.push({ nombre, momento: txt(cc.momento, 40), opciones });
      }
      const nombre = txt(dd.nombre, 80);
      if (nombre && comidas.length) dias.push({ nombre, comidas });
    }
    return dias.length ? { tipo: "nutricion", dias, notas } : null;
  }

  const dias: DiaEntrenamiento[] = [];
  for (const d of lista(o.dias).slice(0, 14)) {
    const dd = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
    const ejercicios: Ejercicio[] = [];
    for (const e of lista(dd.ejercicios).slice(0, 30)) {
      const ee = (e && typeof e === "object" ? e : {}) as Record<string, unknown>;
      const nombre = txt(ee.nombre, 120);
      if (!nombre) continue;
      const s = Number(ee.series);
      ejercicios.push({
        nombre,
        series: Number.isInteger(s) && s > 0 && s <= 20 ? s : null,
        repeticiones: txt(ee.repeticiones, 60),
        descanso: txt(ee.descanso, 40),
        nota: txt(ee.nota, 400),
      });
    }
    const nombre = txt(dd.nombre, 80);
    if (nombre && ejercicios.length) dias.push({ nombre, foco: txt(dd.foco, 80), ejercicios });
  }
  return dias.length ? { tipo: "entrenamiento", dias, notas } : null;
}

/* ------------------------------------------------------------------ *
 * De vuelta a texto
 * ------------------------------------------------------------------ */

/** Cómo se escribe un ejercicio en una línea: «Sentadilla — 4×8, descanso 90 s». */
export function lineaEjercicio(e: Ejercicio): string {
  const carga = [e.series ? `${e.series}×${e.repeticiones ?? "?"}` : e.repeticiones, e.descanso ? `descanso ${e.descanso}` : null]
    .filter(Boolean)
    .join(", ");
  return `${e.nombre}${carga ? ` — ${carga}` : ""}${e.nota ? ` (${e.nota})` : ""}`;
}

/** Cómo se escribe un item de comida: «Arroz basmati — 120 g». */
export function lineaItem(i: ItemComida): string {
  return `${i.alimento}${i.cantidad ? ` — ${i.cantidad}` : ""}`;
}

/**
 * El plan otra vez en texto: lo que se guarda en `plans.contenido`, de donde
 * el panel de la coach saca las calorías y la proteína del plan.
 *
 * Se genera de la estructura en vez de guardar la transcripción por separado:
 * así no pueden decir cosas distintas. Lo que ve la clienta en pantalla y lo
 * que lee la coach salen de la misma fuente.
 */
export function textoDeEstructura(e: Estructura): string {
  const out: string[] = [];
  if (e.tipo === "nutricion") {
    for (const d of e.dias) {
      out.push(`## ${d.nombre}`);
      for (const c of d.comidas) {
        out.push(`### ${c.nombre}${c.momento ? ` (${c.momento})` : ""}`);
        for (const op of c.opciones) {
          if (op.etiqueta) out.push(`${op.etiqueta}:`);
          for (const i of op.items) out.push(`- ${lineaItem(i)}`);
        }
      }
    }
  } else {
    for (const d of e.dias) {
      out.push(`## ${d.nombre}${d.foco ? ` · ${d.foco}` : ""}`);
      for (const ej of d.ejercicios) out.push(`- ${lineaEjercicio(ej)}`);
    }
  }
  if (e.notas.length) {
    out.push("## Indicaciones del plan");
    for (const n of e.notas) out.push(`- ${n}`);
  }
  return out.join("\n");
}
