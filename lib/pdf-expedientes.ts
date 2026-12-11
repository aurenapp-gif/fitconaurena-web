/**
 * Los expedientes en PDF: el mismo contenido que el .md, hecho para leer.
 *
 * El JSON es para dárselo a un programa y el texto para pegarlo en una
 * conversación. Esto es para lo tercero: imprimirlo, repasarlo en el sofá o
 * pasárselo a quien cuadra las comidas sin que tenga que abrir un editor.
 *
 * DOS DECISIONES QUE SE NOTAN AL USARLO:
 *
 *  · CADA CLIENTA EMPIEZA EN UNA PÁGINA NUEVA, y nunca hay dos en la misma
 *    hoja. Ocupa más papel —una ficha entera son dos o tres páginas— y es a
 *    propósito: así se puede separar lo de una y trabajar con ello sin llevar
 *    encima las otras setenta y tres. Por el mismo motivo el nombre va
 *    repetido en el pie de CADA página: una hoja suelta sin nombre no sirve de
 *    nada, y con datos de salud una hoja suelta atribuida a quien no es,
 *    menos.
 *
 *  · LO QUE FALTA VA PRIMERO, NO AL FINAL. En el texto los huecos cierran el
 *    expediente; aquí van arriba, justo debajo de la cabecera. Quien abre esto
 *    es para pautar, y lo que no se sabe de ella condiciona la pauta antes que
 *    cualquier dato que sí esté.
 *
 * Son datos de salud (art. 9 RGPD) y el fichero sale de la plataforma, así que
 * la portada lo dice y el pie lo repite en cada página: cuando alguien
 * encuentra una hoja impresa, el aviso tiene que estar en esa hoja.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { RANGO_PROTEINA, type ExpedienteClienta, type PlanFila } from "@/lib/exportar-clienta";

const A4: [number, number] = [595.28, 841.89];
const MARGEN = 50;
const PIE = 34;
const ANCHO = A4[0] - MARGEN * 2;

const TINTA = rgb(0.11, 0.11, 0.1);
const SUAVE = rgb(0.38, 0.36, 0.33);
const MARCA = rgb(0.05, 0.43, 0.62);
const ALERTA = rgb(0.69, 0.23, 0.11);
const LINEA = rgb(0.87, 0.85, 0.82);

/**
 * Deja el texto en lo que sabe escribir Helvetica (Latin-1).
 *
 * Igual que en el PDF de estrategia y por el mismo motivo: un carácter que la
 * fuente estándar no tiene no da una letra rara, revienta la generación
 * entera. Aquí importa más todavía, porque el texto lo han escrito setenta y
 * cuatro personas en el móvil: emojis, comillas tipográficas y flechas
 * aparecen solos. Mejor perderlos que perder el fichero.
 */
export function limpio(s: string): string {
  return String(s ?? "")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/[→⟶]/g, "->")
    .replace(/…/g, "...")
    .replace(/[«»]/g, '"')
    .replace(/[   ]/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E¡-ÿ]/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .trimEnd();
}

type Lapiz = {
  pdf: PDFDocument;
  page: PDFPage;
  y: number;
  normal: PDFFont;
  negrita: PDFFont;
  /** Nombre que va al pie. Cambia con cada clienta. */
  pie: string;
};

function pieDePagina(l: Lapiz) {
  const texto = limpio(l.pie);
  if (texto) {
    l.page.drawText(texto, { x: MARGEN, y: PIE, size: 7.5, font: l.normal, color: SUAVE });
  }
  const sello = "Datos de salud - art. 9 RGPD";
  const w = l.normal.widthOfTextAtSize(sello, 7.5);
  l.page.drawText(sello, { x: MARGEN + ANCHO - w, y: PIE, size: 7.5, font: l.normal, color: SUAVE });
}

function nuevaPagina(l: Lapiz) {
  pieDePagina(l);
  l.page = l.pdf.addPage(A4);
  l.y = A4[1] - MARGEN;
}

/** Reserva hueco; si no cabe, pasa de página. */
function sitio(l: Lapiz, alto: number) {
  if (l.y - alto < MARGEN + PIE) nuevaPagina(l);
}

type OpcionesTexto = { size?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; lh?: number; sangria?: number };

/** Un párrafo partido por el ancho de la caja, con salto de página si toca. */
function parrafo(l: Lapiz, texto: string, opts: OpcionesTexto = {}) {
  const size = opts.size ?? 10;
  const font = opts.font ?? l.normal;
  const color = opts.color ?? TINTA;
  const lh = opts.lh ?? size + 4;
  const sangria = opts.sangria ?? 0;
  const ancho = ANCHO - sangria;
  for (const bruto of limpio(texto).split("\n")) {
    const palabras = bruto.split(/\s+/).filter(Boolean);
    if (palabras.length === 0) {
      l.y -= lh * 0.6;
      continue;
    }
    let linea = "";
    let primera = true;
    const escribe = (s: string) => {
      sitio(l, lh);
      // La continuación de una línea larga se mete un poco más: así se ve de
      // un vistazo que sigue siendo la misma respuesta y no la siguiente.
      l.page.drawText(s, { x: MARGEN + sangria + (primera ? 0 : 9), y: l.y, size, font, color });
      l.y -= lh;
      primera = false;
    };
    for (const w of palabras) {
      const prueba = linea ? `${linea} ${w}` : w;
      if (font.widthOfTextAtSize(prueba, size) > ancho - (primera ? 0 : 9) && linea) {
        escribe(linea);
        linea = w;
      } else linea = prueba;
    }
    if (linea) escribe(linea);
  }
}

function titulo(l: Lapiz, texto: string, color = MARCA) {
  sitio(l, 40);
  l.y -= 12;
  l.page.drawText(limpio(texto).toUpperCase(), { x: MARGEN, y: l.y, size: 8.5, font: l.negrita, color });
  l.y -= 7;
  l.page.drawLine({ start: { x: MARGEN, y: l.y }, end: { x: MARGEN + ANCHO, y: l.y }, thickness: 0.8, color: LINEA });
  l.y -= 13;
}

/** «Pregunta → respuesta», con la respuesta en negrita y lo que falta en rojo. */
function dato(l: Lapiz, etiqueta: string, valor: string | null) {
  const falta = valor === null;
  parrafo(l, `${etiqueta}: ${falta ? "(sin contestar)" : valor}`, {
    size: 10,
    color: falta ? ALERTA : TINTA,
  });
}

const num = (v: number | null, unidad: string): string | null =>
  v === null ? null : `${String(v).replace(".", ",")} ${unidad}`;

const coma = (v: number) => String(v).replace(".", ",");

function lineaPlan(f: PlanFila | null): string {
  if (f === null) return "(ninguna)";
  const partes = [
    f.titulo ?? "Sin titulo",
    f.fecha,
    f.kcal !== null ? `${f.kcal} kcal` : null,
    f.proteina_g !== null ? `${f.proteina_g} g de proteina` : null,
  ].filter(Boolean);
  return partes.join(" · ");
}

export type DatosPdfExpedientes = {
  expedientes: ExpedienteClienta[];
  fecha: Date;
  /** Quién lo descarga. Va en la portada: un fichero así no es anónimo. */
  descargadoPor: string;
  /** Tablas que no se han podido leer, si alguna falló. */
  noDisponible?: string[];
};

const fechaLarga = (d: Date) =>
  d.toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });

/** Una página por clienta (o más, si tiene mucho historial). */
function expediente(l: Lapiz, x: ExpedienteClienta) {
  const quien = x.clienta.nombre_completo ?? x.clienta.nombre ?? x.clienta.email;
  l.pie = quien;

  // ---- Cabecera ------------------------------------------------------------
  l.page.drawText(limpio(quien), { x: MARGEN, y: l.y, size: 17, font: l.negrita, color: TINTA });
  l.y -= 15;
  const cabecera = [
    "mujer",
    x.clienta.edad !== null ? `${x.clienta.edad} anos` : null,
    x.clienta.fecha_nacimiento ? `nacida el ${x.clienta.fecha_nacimiento}` : null,
    x.clienta.email,
    x.clienta.alta ? `alta el ${x.clienta.alta}` : null,
  ].filter(Boolean).join(" · ");
  parrafo(l, cabecera, { size: 9, color: SUAVE });

  // ---- Lo que falta, arriba ------------------------------------------------
  if (x.huecos.length > 0) {
    titulo(l, `Lo que NO sabemos de ella (${x.huecos.length})`, ALERTA);
    parrafo(l, "No lo rellenes a ojo: preguntaselo o dejalo fuera de la pauta.", { size: 9, color: SUAVE });
    l.y -= 3;
    for (const h of x.huecos) parrafo(l, `- ${h}`, { size: 10, color: ALERTA });
  }

  // ---- Datos básicos -------------------------------------------------------
  const b = x.basicos;
  titulo(l, "Datos basicos");
  dato(l, "Altura", num(b.altura_cm, "cm"));
  dato(l, "Peso de partida", num(b.peso_partida_kg, "kg") && `${num(b.peso_partida_kg, "kg")}`
    + (b.peso_partida_origen ? ` (${b.peso_partida_origen})` : ""));
  dato(l, "Peso de hoy", num(b.peso_actual_kg, "kg"));
  dato(l, "Peso objetivo", num(b.peso_objetivo_kg, "kg"));
  dato(l, "Objetivo", b.objetivo);

  // ---- Salud ---------------------------------------------------------------
  if (x.salud) {
    titulo(l, `Salud - anexo firmado el ${x.salud.firmadoEl}`);
    if (x.salud.avisos > 0) {
      parrafo(l, `${x.salud.avisos} respuesta${x.salud.avisos === 1 ? "" : "s"} afirmativa${x.salud.avisos === 1 ? "" : "s"} en el cribado.`,
        { size: 10, font: l.negrita, color: ALERTA });
      l.y -= 3;
    }
    for (const r of x.salud.respuestas) dato(l, r.pregunta, r.respuesta);
    if (x.salud.detalle) dato(l, "Detalle de las afirmativas", x.salud.detalle);
  } else {
    titulo(l, "Salud", ALERTA);
    parrafo(l, "No ha firmado el anexo de salud: no hay cribado. No se le puede pautar a ciegas.",
      { size: 10, color: ALERTA });
  }

  // ---- Lo pautado ----------------------------------------------------------
  titulo(l, "Lo que le has pautado");
  if (x.plan) {
    const p = x.plan;
    dato(l, "Primera pauta", lineaPlan(p.inicial));
    dato(l, "Pauta de ahora", lineaPlan(p.actual));
    if (p.proteina_g_por_kg !== null) {
      const dentro = p.proteina_en_rango;
      parrafo(l,
        `Proteina: ${coma(p.proteina_g_por_kg)} g por kilo (para ${num(p.peso_usado_kg, "kg")}), `
        + `${dentro ? "dentro" : "FUERA"} de ${coma(RANGO_PROTEINA.min)}-${coma(RANGO_PROTEINA.max)}`,
        { size: 10, font: dentro ? l.normal : l.negrita, color: dentro ? TINTA : ALERTA });
    } else {
      parrafo(l, "Proteina: no se puede calcular por kilo, falta el peso o los gramos", { size: 10, color: ALERTA });
    }
  } else {
    parrafo(l, "Todavia no tiene ninguna pauta de nutricion.", { size: 10, color: ALERTA });
  }

  // ---- Seguimiento ---------------------------------------------------------
  titulo(l, "Seguimiento, revision a revision");
  if (x.seguimiento.length > 0) {
    for (const r of x.seguimiento) {
      const partes = [
        num(r.peso_kg, "kg"),
        r.cintura_cm !== null ? `cintura ${num(r.cintura_cm, "cm")}` : null,
        r.cadera_cm !== null ? `cadera ${num(r.cadera_cm, "cm")}` : null,
        r.cumplimiento_pct !== null ? `cumplio el plan al ${r.cumplimiento_pct} %` : null,
        r.pasos_dia !== null ? `${r.pasos_dia.toLocaleString("es-ES")} pasos` : null,
        num(r.agua_l, "L de agua"),
        r.dias_entrenados_semana !== null ? `${r.dias_entrenados_semana} dias de entreno` : null,
        r.comidas_fuera_semana !== null ? `${r.comidas_fuera_semana} comidas fuera` : null,
      ].filter(Boolean);
      parrafo(l, `${r.fecha}: ${partes.length > 0 ? partes.join(" · ") : "(no apunto nada)"}`, { size: 9.5 });
    }
  } else {
    parrafo(l, "Ninguna revision registrada: no hay con que saber si va mejor o peor.", { size: 10, color: ALERTA });
  }

  // ---- El cuestionario, grupo a grupo -------------------------------------
  for (const [grupo, filas] of Object.entries(x.cuestionario)) {
    titulo(l, grupo);
    for (const r of filas) dato(l, r.pregunta, r.respuesta);
  }
}

export async function pdfExpedientes(d: DatosPdfExpedientes): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const normal = await pdf.embedFont(StandardFonts.Helvetica);
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold);
  const l: Lapiz = { pdf, page: pdf.addPage(A4), y: A4[1] - MARGEN, normal, negrita, pie: "" };

  const n = d.expedientes.length;
  pdf.setTitle(limpio(`Expedientes de Fit con Aurena - ${n} clienta${n === 1 ? "" : "s"}`));
  pdf.setAuthor("Programa FITCON");
  pdf.setSubject("Datos de salud (art. 9 RGPD). Uso limitado a la elaboracion y el seguimiento del Programa.");
  pdf.setCreationDate(d.fecha);

  // ---- Portada -------------------------------------------------------------
  l.page.drawText("PROGRAMA FITCON", { x: MARGEN, y: l.y, size: 9, font: negrita, color: MARCA });
  l.y -= 30;
  l.page.drawText(limpio(`${n} expediente${n === 1 ? "" : "s"}`), { x: MARGEN, y: l.y, size: 26, font: negrita, color: TINTA });
  l.y -= 18;
  parrafo(l, `Generado el ${fechaLarga(d.fecha)} · descargado por ${d.descargadoPor}`, { size: 10, color: SUAVE });

  titulo(l, "Esto son datos de salud", ALERTA);
  parrafo(l,
    "Dentro van antecedentes de trastornos alimentarios, embarazos, medicacion y diagnosticos "
    + "(art. 9 del RGPD). El consentimiento que firmo cada clienta cubre elaborar y seguir su "
    + "programa: sirve para eso y no para otra cosa.",
    { size: 10 });
  l.y -= 4;
  parrafo(l,
    "En cuanto este fichero sale de la plataforma ya no lo protege la plataforma. No lo subas a "
    + "ningun sitio que no controles, no lo reenvies y borralo cuando termines. Si lo imprimes, "
    + "recoge las hojas: cada una lleva el nombre de una clienta y su historial medico.",
    { size: 10 });

  if (d.noDisponible && d.noDisponible.length > 0) {
    titulo(l, "Fichero incompleto", ALERTA);
    parrafo(l, `No se ha podido leer ${d.noDisponible.join(", ")}. Lo que falte sale como no contestado, `
      + "que no es lo mismo que una respuesta en blanco.", { size: 10, color: ALERTA });
  }

  titulo(l, "Como leerlo");
  parrafo(l, "Por orden de email. Cada clienta empieza en una pagina nueva y nunca hay dos en la "
    + "misma hoja, asi que se puede separar lo de una. Lo que no ha contestado sale en rojo y, "
    + "cuando falta algo que hace falta para pautar, se lista arriba del todo. Un hueco no es un "
    + "cero: preguntaselo antes de cuadrarle nada.", { size: 10, color: SUAVE });

  // ---- Un expediente por página -------------------------------------------
  for (const x of d.expedientes) {
    nuevaPagina(l);
    expediente(l, x);
  }
  pieDePagina(l);

  // ---- Numeración, al final porque hasta ahora no se sabía el total --------
  const paginas = pdf.getPages();
  paginas.forEach((p, i) => {
    const s = `${i + 1} / ${paginas.length}`;
    const w = normal.widthOfTextAtSize(s, 7.5);
    p.drawText(s, { x: (A4[0] - w) / 2, y: PIE, size: 7.5, font: normal, color: SUAVE });
  });

  return pdf.save();
}
