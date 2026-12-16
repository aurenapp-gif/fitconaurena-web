/**
 * EL PDF DEL PLAN DE ACCIÓN, CON LA MARCA PUESTA.
 *
 * El documento que recibía una clienta nueva salía de un Google Docs: tipografía
 * por defecto, márgenes por defecto y ni un color. Dice exactamente lo mismo
 * —el texto vive en `lib/bienvenida-texto.ts` y no se toca—, pero ahora llega
 * con los colores de la app: el crema del fondo, el rosa de lo que importa y el
 * amarillo de lo que se rellena.
 *
 * SE DIBUJA EN CADA ENVÍO, no se guarda un fichero en el repositorio. Son unas
 * décimas de segundo y así nunca hay dos versiones: la que se manda es siempre
 * la del texto de arriba.
 *
 * HELVETICA SOLO ESCRIBE LATIN-1. Un carácter fuera de esa tabla —un emoji, una
 * comilla tipográfica— no es que salga feo: revienta la generación entera y la
 * clienta se queda sin correo. Por eso TODO el texto pasa por `limpio()` antes
 * de dibujarse. El corazón azul de su documento no se puede escribir con esta
 * tipografía, así que se dibuja a mano con vectores, en rosa.
 */

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  APERTURA, APERTURA_2, CIERRE_ANTES, CIERRE_DESPUES, CIERRE_FUERTE, CIERRE_TITULO,
  CIERRE_ULTIMA, CITA, DESPEDIDA_1, DESPEDIDA_2, ENCABEZADO, ENHORABUENA,
  PASOS, PLAN_ENTRADA, PLAN_TITULO,
} from "@/lib/bienvenida-texto";

const A4: [number, number] = [595.28, 841.89];
const MARGEN = 56;
const ANCHO = A4[0] - MARGEN * 2;
const PIE = 42;

/* Los mismos tonos de app/globals.css. Aquí van literales porque un PDF no lee
   variables CSS, igual que pasa con los correos. */
const CREMA = rgb(1, 0.988, 0.961);        /* #FFFCF5 */
const BLANCO = rgb(1, 1, 1);
const TINTA = rgb(0.122, 0.106, 0.086);    /* #1F1B16 */
const TINTA_2 = rgb(0.431, 0.416, 0.388);  /* #6E6A63 */
const TINTA_3 = rgb(0.604, 0.573, 0.529);  /* #9A9287 */
const ROSA = rgb(0.839, 0.18, 0.388);      /* #D62E63 */
const AMARILLO = rgb(1, 0.788, 0.235);     /* #FFC93C */
const AMARILLO_SUAVE = rgb(1, 0.965, 0.875); /* #FFF6DF */
const AMARILLO_TINTA = rgb(0.541, 0.392, 0); /* #8A6400 */
const LINEA = rgb(0.953, 0.929, 0.886);    /* #F3EDE2 */

/**
 * Deja el texto en lo que Helvetica sabe escribir.
 *
 * Es casi el `limpio()` de `lib/pdf-expedientes.ts` con UNA diferencia: aquí
 * las comillas angulares se quedan. Aquel aplana «...» a comillas rectas
 * porque viene de respuestas tecleadas por cincuenta personas; este texto lo
 * ha escrito la coach y sus «CAMINO AL OBJETIVO» son el nombre de un módulo.
 * « y » están en Latin-1, así que Helvetica las escribe sin problema.
 */
export function limpio(s: string): string {
  return String(s ?? "")
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/…/g, "...")
    .replace(/[   ]/g, " ")
    .replace(/[^\x09\x0A\x0D\x20-\x7E¡-ÿ]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

/** Las líneas en que cabe un texto, partiendo por palabras. */
function partir(texto: string, font: PDFFont, tam: number, ancho: number): string[] {
  const palabras = limpio(texto).split(" ").filter(Boolean);
  const lineas: string[] = [];
  let actual = "";
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (font.widthOfTextAtSize(prueba, tam) <= ancho) {
      actual = prueba;
    } else {
      if (actual) lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  return lineas.length ? lineas : [""];
}

/** Un corazón, que es lo que su documento lleva y la tipografía no puede escribir. */
function corazon(page: PDFPage, x: number, y: number, tam: number, color: ReturnType<typeof rgb>) {
  const s = tam / 24;
  page.drawSvgPath(
    "M12 21.6 3.9 13.5a5.2 5.2 0 0 1 0-7.4 5.2 5.2 0 0 1 7.4 0l.7.7.7-.7a5.2 5.2 0 0 1 7.4 0 5.2 5.2 0 0 1 0 7.4z",
    { x, y, scale: s, color, borderWidth: 0 },
  );
}

type Lapiz = {
  pdf: PDFDocument;
  page: PDFPage;
  y: number;
  normal: PDFFont;
  negrita: PDFFont;
  cursiva: PDFFont;
  paginas: PDFPage[];
};

function nuevaPagina(l: Lapiz): void {
  l.page = l.pdf.addPage(A4);
  l.paginas.push(l.page);
  l.page.drawRectangle({ x: 0, y: 0, width: A4[0], height: A4[1], color: CREMA });
  l.y = A4[1] - MARGEN;
}

/** Abre página si lo que viene no cabe. Devuelve true si ha saltado. */
function sitio(l: Lapiz, alto: number): boolean {
  if (l.y - alto >= PIE + 16) return false;
  nuevaPagina(l);
  return true;
}

function parrafo(
  l: Lapiz,
  texto: string,
  opts: { tam?: number; font?: PDFFont; color?: ReturnType<typeof rgb>; interlinea?: number; abajo?: number; x?: number; ancho?: number } = {},
): void {
  const tam = opts.tam ?? 10.5;
  const font = opts.font ?? l.normal;
  const color = opts.color ?? TINTA_2;
  const alto = opts.interlinea ?? tam * 1.52;
  const x = opts.x ?? MARGEN;
  const ancho = opts.ancho ?? ANCHO;
  for (const linea of partir(texto, font, tam, ancho)) {
    sitio(l, alto);
    l.y -= alto;
    l.page.drawText(linea, { x, y: l.y, size: tam, font, color });
  }
  l.y -= opts.abajo ?? 9;
}

/** El encabezado del documento: una franja rosa con el título dentro. */
function portada(l: Lapiz): void {
  const alto = 164;
  l.page.drawRectangle({ x: 0, y: A4[1] - alto, width: A4[0], height: alto, color: ROSA });
  l.page.drawText(limpio("PROGRAMA FITCON®"), {
    x: MARGEN, y: A4[1] - 48, size: 9.5, font: l.negrita, color: rgb(1, 0.78, 0.86),
  });
  let y = A4[1] - 82;
  for (const linea of partir(ENCABEZADO, l.negrita, 25, ANCHO - 46)) {
    l.page.drawText(linea, { x: MARGEN, y, size: 25, font: l.negrita, color: BLANCO });
    y -= 30;
  }
  corazon(l.page, A4[0] - MARGEN - 26, A4[1] - 60, 26, rgb(1, 0.78, 0.86));
  l.y = A4[1] - alto - 32;
}

/** El rótulo de una parte: una línea fina encima y el título en rosa. */
function seccion(l: Lapiz, titulo: string): void {
  sitio(l, 86);
  l.y -= 14;
  l.page.drawRectangle({ x: MARGEN, y: l.y, width: 46, height: 3, color: AMARILLO });
  l.y -= 26;
  for (const linea of partir(titulo, l.negrita, 16, ANCHO)) {
    l.page.drawText(linea, { x: MARGEN, y: l.y, size: 16, font: l.negrita, color: ROSA });
    l.y -= 21;
  }
  l.y -= 6;
}

/** Un paso: el número en un círculo rosa y su título al lado. */
function paso(l: Lapiz, n: number, titulo: string): void {
  // El título no se queda solo al final de una página: se reserva sitio para
  // él y para las dos primeras líneas de lo que viene detrás.
  sitio(l, 78);
  l.y -= 26;
  const r = 11.5;
  l.page.drawCircle({ x: MARGEN + r, y: l.y + 4, size: r, color: ROSA });
  const ancho = l.negrita.widthOfTextAtSize(String(n), 11);
  l.page.drawText(String(n), {
    x: MARGEN + r - ancho / 2, y: l.y, size: 11, font: l.negrita, color: BLANCO,
  });
  const x = MARGEN + r * 2 + 12;
  const lineas = partir(titulo, l.negrita, 12, ANCHO - (x - MARGEN));
  lineas.forEach((linea, i) => {
    if (i > 0) l.y -= 16;
    l.page.drawText(linea, { x, y: l.y, size: 12, font: l.negrita, color: TINTA });
  });
  l.y -= 14;
}

/** Un punto de una lista: bolita amarilla, la parte en negrita y el resto. */
function punto(l: Lapiz, fuerte: string, texto: string): void {
  const x = MARGEN + 16;
  const ancho = ANCHO - 16;
  const tam = 10.5;
  const alto = 15.5;
  // La negrita y el resto van seguidos, así que se parte el conjunto a mano:
  // se mide lo que ocupa la parte fuerte y se sigue escribiendo detrás.
  const palabras = limpio(texto).split(" ").filter(Boolean);
  const fuerteLimpio = limpio(fuerte);
  let linea = "";
  let primera = true;
  const dibujar = () => {
    sitio(l, alto);
    l.y -= alto;
    let cursor = x;
    if (primera) {
      l.page.drawCircle({ x: MARGEN + 4.5, y: l.y + 3.4, size: 2.6, color: AMARILLO_TINTA });
      l.page.drawText(fuerteLimpio, { x: cursor, y: l.y, size: tam, font: l.negrita, color: TINTA });
      cursor += l.negrita.widthOfTextAtSize(fuerteLimpio, tam) + l.normal.widthOfTextAtSize(" ", tam);
      primera = false;
    }
    if (linea) l.page.drawText(linea, { x: cursor, y: l.y, size: tam, font: l.normal, color: TINTA_2 });
    linea = "";
  };
  let disponible = ancho - l.negrita.widthOfTextAtSize(fuerteLimpio, tam) - l.normal.widthOfTextAtSize(" ", tam);
  for (const p of palabras) {
    const prueba = linea ? `${linea} ${p}` : p;
    if (l.normal.widthOfTextAtSize(prueba, tam) <= disponible) {
      linea = prueba;
    } else {
      dibujar();
      disponible = ancho;
      linea = p;
    }
  }
  if (linea || primera) dibujar();
  l.y -= 7;
}

/** La frase que es el centro del mensaje, en un recuadro amarillo. */
function cita(l: Lapiz, texto: string): void {
  const tam = 12.5;
  const alto = 18;
  const lineas = partir(texto, l.cursiva, tam, ANCHO - 54);
  const caja = lineas.length * alto + 34;
  sitio(l, caja + 12);
  l.y -= 10;
  const arriba = l.y;
  l.page.drawRectangle({ x: MARGEN, y: arriba - caja, width: ANCHO, height: caja, color: AMARILLO_SUAVE });
  l.page.drawRectangle({ x: MARGEN, y: arriba - caja, width: 4, height: caja, color: AMARILLO });
  let y = arriba - 24;
  for (const linea of lineas) {
    l.page.drawText(linea, { x: MARGEN + 26, y, size: tam, font: l.cursiva, color: AMARILLO_TINTA });
    y -= alto;
  }
  l.y = arriba - caja - 14;
}

/** La despedida: franja rosa con las dos últimas frases. */
function despedida(l: Lapiz): void {
  // Medidas justas a propósito: con la franja más alta se iba sola a una cuarta
  // página y la clienta abría un folio con una caja rosa y nada más.
  const caja = 84;
  sitio(l, caja + 12);
  l.y -= 10;
  const arriba = l.y;
  l.page.drawRectangle({ x: MARGEN, y: arriba - caja, width: ANCHO, height: caja, color: ROSA });
  l.page.drawText(limpio(DESPEDIDA_1), {
    x: MARGEN + 26, y: arriba - 36, size: 16, font: l.negrita, color: BLANCO,
  });
  l.page.drawText(limpio(DESPEDIDA_2), {
    x: MARGEN + 26, y: arriba - 60, size: 16, font: l.negrita, color: AMARILLO,
  });
  corazon(l.page, MARGEN + ANCHO - 50, arriba - 56, 26, rgb(1, 0.78, 0.86));
  l.y = arriba - caja - 10;
}

/**
 * El PDF entero. Siempre el mismo para todas: es el plan de acción del
 * programa, no una carta personalizada.
 */
export async function pdfBienvenida(): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const l: Lapiz = {
    pdf,
    page: null as unknown as PDFPage,
    y: 0,
    normal: await pdf.embedFont(StandardFonts.Helvetica),
    negrita: await pdf.embedFont(StandardFonts.HelveticaBold),
    cursiva: await pdf.embedFont(StandardFonts.HelveticaOblique),
    paginas: [],
  };

  nuevaPagina(l);
  portada(l);

  for (const p of APERTURA) parrafo(l, p, { tam: 11, interlinea: 16.5 });

  // «¡ENHORABUENA!» es el único grito del documento y va en rosa, grande.
  sitio(l, 48);
  l.y -= 30;
  l.page.drawText(limpio(ENHORABUENA), { x: MARGEN, y: l.y, size: 22, font: l.negrita, color: ROSA });
  l.y -= 24;

  for (const p of APERTURA_2) parrafo(l, p, { tam: 11, interlinea: 16.5 });

  seccion(l, PLAN_TITULO);
  for (const p of PLAN_ENTRADA) parrafo(l, p);

  for (const p of PASOS) {
    paso(l, p.n, p.titulo);
    for (const linea of p.cuerpo) {
      if (linea.tipo === "li") punto(l, linea.fuerte, linea.texto);
      else parrafo(l, linea.texto);
    }
    l.y -= 6;
  }

  seccion(l, CIERRE_TITULO);
  for (const p of CIERRE_ANTES) parrafo(l, p);
  cita(l, CITA);
  for (const p of CIERRE_DESPUES) parrafo(l, p);
  parrafo(l, CIERRE_FUERTE, { font: l.negrita, color: TINTA });
  parrafo(l, CIERRE_ULTIMA, { tam: 11 });
  despedida(l);

  // Los pies, al final, cuando ya se sabe cuántas páginas hay.
  const total = l.paginas.length;
  l.paginas.forEach((page, i) => {
    page.drawRectangle({ x: MARGEN, y: PIE + 16, width: ANCHO, height: 0.7, color: LINEA });
    page.drawText(limpio("Programa FITCON® · fitconaurena.com"), {
      x: MARGEN, y: PIE, size: 8, font: l.normal, color: TINTA_3,
    });
    const txt = `${i + 1} de ${total}`;
    page.drawText(txt, {
      x: MARGEN + ANCHO - l.normal.widthOfTextAtSize(txt, 8), y: PIE, size: 8, font: l.normal, color: TINTA_3,
    });
  });

  pdf.setTitle(limpio(ENCABEZADO));
  pdf.setSubject(limpio("Tu primer plan de accion dentro del Programa FITCON"));
  pdf.setProducer("fitconaurena.com");
  pdf.setCreator("fitconaurena.com");

  return pdf.save();
}

/** El nombre con el que llega adjunto al correo. */
export const NOMBRE_PDF = "Bienvenida-FITCON-tu-plan-de-accion.pdf";
