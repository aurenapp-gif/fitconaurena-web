/**
 * Generación del PDF de contrato FIRMADO (solo servidor, runtime nodejs).
 *
 * Si la plantilla trae CAMPOS DE FORMULARIO (AcroForm) con los nombres que usa
 * la app, los datos de la clienta se escriben DENTRO del propio documento (en
 * los huecos de «Nombre y apellidos», «Documento de identidad», las casillas
 * SÍ/NO del cribado de salud…) y el formulario se aplana para que queden fijos
 * y nadie pueda modificarlos.
 *
 * Si la plantilla no trae campos (por ejemplo, un PDF subido a mano), se
 * mantiene el comportamiento anterior: se añade una página con los datos
 * rellenados, para no perder esa información.
 *
 * En ambos casos se añade al final una página de FIRMA con el trazo dibujado,
 * nombre, email, fecha/hora, IP y navegador (evidencia eIDAS de firma
 * electrónica simple).
 */

import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";
import { ENTRADILLA_IMPAGO, TITULO_IMPAGO, clausulasImpago } from "@/lib/impago";
import {
  revisaRelleno,
  OPCION_INMEDIATO,
  OPCION_DIFERIDO,
  DIAS_DESISTIMIENTO,
  CONDICION_CONSUMIDOR,
  CONDICION_PROFESIONAL,
  IMAGEN_ANONIMO,
  IMAGEN_NO,
  IMAGEN_SI,
  FORMAS_PAGO,
  PAGO_CUOTAS,
  PAGO_FINANCIACION,
  PAGO_UNICO,
  type ContractField,
  type ContractKind,
} from "@/lib/contract";

const A4: [number, number] = [595.28, 841.89];
const INK = rgb(0.04, 0.04, 0.04);
const MUTED = rgb(0.42, 0.42, 0.42);
const BRAND = rgb(0.79, 1, 0);

export type SignedPdfInput = {
  template: ArrayBuffer;
  signaturePng: Uint8Array;
  signerName: string;
  signerEmail: string;
  signedAt: Date;
  ip: string;
  userAgent: string;
  version: number;
  kind: ContractKind;
  title: string;
  fields: ContractField[];
  fieldValues: Record<string, unknown>;
  /** Día en que arranca el servicio. Con inicio inmediato es hoy; con el
   *  diferido, catorce días después. Sirve para el Anexo III (fecha de inicio). */
  serviceStart?: Date;
  /**
   * Se llama con lo que haya quedado mal en el documento terminado (vacío si
   * está bien) y con si los datos han entrado en los huecos del propio contrato
   * o han tenido que ir a una página añadida al final.
   *
   * Es el aviso que no existía: antes un contrato podía salir con la forma de
   * pago en blanco y nadie se enteraba.
   */
  alRevisar?: (fallos: string[], enSitio: boolean) => void;
};

function madridStamp(d: Date): string {
  return new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Convierte un valor de campo en algo legible en el PDF. */
function display(field: ContractField, value: unknown): string {
  if (field.type === "checkbox") return value === true ? "Aceptado" : "No aceptado";
  if (field.type === "yesno") {
    const v = String(value ?? "").toLowerCase();
    if (v === "si") return "SÍ";
    if (v === "no") return "NO";
    return "—";
  }
  if (field.type === "date") {
    const raw = String(value ?? "");
    if (!raw) return "—";
    // ISO YYYY-MM-DD → dd/mm/aaaa
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : raw;
  }
  const s = String(value ?? "").trim();
  return s.length ? s : "—";
}

/** Escribe texto envuelto por anchura, avanzando `y`. Devuelve el nuevo `y`. */
function drawWrapped(page: PDFPage, text: string, opts: { x: number; y: number; maxW: number; size: number; font: PDFFont; color: ReturnType<typeof rgb>; lineHeight?: number }): number {
  const { x, maxW, size, font, color } = opts;
  const lh = opts.lineHeight ?? size + 4;
  let y = opts.y;
  const paragraphs = String(text).split(/\n/);
  for (const para of paragraphs) {
    const words = para.split(/\s+/);
    let line = "";
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) > maxW && line) {
        page.drawText(line, { x, y, size, font, color });
        y -= lh;
        line = w;
      } else {
        line = test;
      }
    }
    if (line) {
      page.drawText(line, { x, y, size, font, color });
      y -= lh;
    }
  }
  return y;
}

/** Texto plano de un valor, para escribirlo en un campo del PDF. */
function asText(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** dd/mm/aaaa a partir de un ISO yyyy-mm-dd (o el valor tal cual si no lo es). */
function dmy(v: unknown): string {
  const raw = asText(v);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : raw;
}

/** Lo que ha salido de rellenar la plantilla. */
type Relleno = {
  /** Cuántos campos se han rellenado. 0 = la plantilla no tiene formulario. */
  filled: number;
  /**
   * Lo que ha quedado mal en el documento terminado, en cristiano. Vacío es que
   * está bien. Quien llama decide qué hacer; aquí solo se comprueba.
   */
  fallos: string[];
};

/**
 * Escribe los datos de la clienta en los campos de formulario de la plantilla y
 * COMPRUEBA EL RESULTADO.
 *
 * Lo segundo es nuevo y es lo importante: antes bastaba con que se rellenara
 * algún campo, y por eso salieron 42 contratos con la forma de pago en blanco.
 */
async function fillTemplateForm(pdf: PDFDocument, opts: SignedPdfInput): Promise<Relleno> {
  const form = pdf.getForm();
  const names = new Set(form.getFields().map((f) => f.getName()));
  if (names.size === 0) return { filled: 0, fallos: [] };

  const v = opts.fieldValues;
  const texts: Record<string, string> = {};
  const checks: string[] = [];

  if (opts.kind === "anexo_salud") {
    texts.nombre_completo = asText(v.nombre_completo) || opts.signerName;
    texts.fecha_nacimiento = dmy(v.fecha_nacimiento);
    texts.emergencia = [asText(v.emergencia_nombre), asText(v.emergencia_telefono)]
      .filter(Boolean).join(" · ");
    texts.detalle_afirmativas = asText(v.detalle_afirmativas);
    texts.fecha = new Intl.DateTimeFormat("es-ES", {
      timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric",
    }).format(opts.signedAt);

    // Cribado: una casilla por respuesta (SÍ / NO).
    for (const f of opts.fields) {
      if (f.type === "yesno") {
        const ans = asText(v[f.key]).toLowerCase();
        if (ans === "si" || ans === "no") checks.push(`${f.key}_${ans}`);
      } else if (f.type === "checkbox" && v[f.key] === true) {
        checks.push(f.key);
      }
    }
  } else {
    texts.nombre_completo = asText(v.nombre_completo) || opts.signerName;
    texts.dni = asText(v.dni);
    // El domicilio del contrato es una sola línea: calle, CP y ciudad juntos.
    const cp = [asText(v.codigo_postal), asText(v.ciudad)].filter(Boolean).join(" ");
    texts.domicilio = [asText(v.domicilio), cp].filter(Boolean).join(", ");
    texts.pais = asText(v.pais);
    texts.email = opts.signerEmail;
    texts.telefono = asText(v.telefono);
    texts.fecha_nacimiento = dmy(v.fecha_nacimiento);
    const dia = new Intl.DateTimeFormat("es-ES", {
      timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric",
    }).format(opts.signedAt);
    texts.lugar_fecha = [asText(v.ciudad), dia].filter(Boolean).join(", ");

    // ---- ANEXO II-A: la elección sobre el inicio del servicio ----
    // Esto es lo que faltaba. Sin estas casillas marcadas, el contrato no
    // acredita ni la petición expresa de inicio inmediato ni el reconocimiento
    // de pérdida del derecho, y la clienta conserva los 14 días completos.
    const eleccion = asText(v.inicio_servicio);
    if (eleccion === OPCION_INMEDIATO) checks.push("inicio_opcion1");
    if (eleccion === OPCION_DIFERIDO) checks.push("inicio_opcion2");
    // Solo con inicio inmediato: con el diferido no hay nada que reconocer.
    if (eleccion === OPCION_INMEDIATO && v.reconoce_perdida === true) checks.push("reconoce_perdida");

    // Fecha y firma de los tres anexos que la piden.
    const dmyHoy = new Intl.DateTimeFormat("es-ES", {
      timeZone: "Europe/Madrid", day: "2-digit", month: "2-digit", year: "numeric",
    }).format(opts.signedAt);
    for (const p of ["anexo1", "anexo2", "anexo3b", "anexo4"]) {
      texts[`${p}_firma`] = texts.nombre_completo;
      texts[`${p}_fecha`] = dmyHoy;
    }
    // La clienta rellena el Anexo I en la misma sesión, así que consta recibido.
    checks.push("anexo1_recibido");

    // Datos del servicio que se calculan solos (Anexo III).
    if (opts.serviceStart) {
      texts.fecha_inicio = new Intl.DateTimeFormat("es-ES", {
        timeZone: "Europe/Madrid", day: "numeric", month: "long", year: "numeric",
      }).format(opts.serviceStart);
    }

    /* ---- ANEXO III: FORMA DE PAGO ----
     *
     * Estas tres casillas llevaban en el PDF desde el principio y la app no
     * marcaba ninguna: los 42 contratos firmados hasta hoy salieron sin decir
     * cómo se paga. Es la parte que hay que enseñar cuando alguien deja de
     * pagar, y era la única que iba en blanco.
     */
    const pago = asText(v.forma_pago);
    if (pago === PAGO_UNICO) checks.push("pago_unico");
    if (pago === PAGO_FINANCIACION) checks.push("pago_financiacion");
    if (pago === PAGO_CUOTAS) checks.push("pago_cuotas");

    /*
     * El día de cargo SOLO cuando cobramos nosotros.
     *
     * Es el día del mes en que se le dio de alta, que es cuando arranca el
     * primer pago. Con Sequra no se escribe nada: las fechas las pone Sequra, y
     * poner una nuestra sería prometer un calendario que no controlamos. Con
     * pago único no hay cuota que cargar.
     */
    if (pago === PAGO_CUOTAS) texts.dia_cargo = asText(v.dia_cargo);

    // ---- ANEXO III: consumidora o profesional ----
    const condicion = asText(v.condicion_cliente);
    if (condicion === CONDICION_CONSUMIDOR) checks.push("condicion_consumidor");
    if (condicion === CONDICION_PROFESIONAL) {
      checks.push("condicion_profesional");
      texts.nif_empresa = asText(v.nif_empresa);
    }

    // ---- ANEXO IV: derechos de imagen ----
    const imagen = asText(v.derechos_imagen);
    if (imagen === IMAGEN_ANONIMO) checks.push("img_anonimo");
    if (imagen === IMAGEN_NO) checks.push("img_no_autorizo");
    if (imagen === IMAGEN_SI) {
      const usos = new Set((Array.isArray(v.usos_imagen) ? v.usos_imagen : []).map(String));
      if (usos.has("fotos")) checks.push("img_fotos");
      if (usos.has("testimonio")) checks.push("img_testimonio");
      if (usos.has("nombre")) checks.push("img_nombre");
      for (const canal of (Array.isArray(v.canales_imagen) ? v.canales_imagen : []).map(String)) {
        checks.push(`canal_${canal}`);
      }
    }
  }

  let filled = 0;
  // Lo que de verdad ha entrado en el documento, no lo que queríamos meter: un
  // campo de otro tipo, o con otro nombre, falla en silencio y hay que notarlo.
  const escritos = new Set<string>();
  const marcadas = new Set<string>();
  for (const [key, value] of Object.entries(texts)) {
    if (!value || !names.has(key)) continue;
    try { form.getTextField(key).setText(value); escritos.add(key); filled++; } catch { /* campo de otro tipo */ }
  }
  for (const key of checks) {
    if (!names.has(key)) continue;
    try { form.getCheckBox(key).check(); marcadas.add(key); filled++; } catch { /* campo de otro tipo */ }
  }
  if (filled === 0) return { filled: 0, fallos: [] };

  // EL CONTRATO TERMINADO, REVISADO. El anexo de salud no lleva ninguno de
  // estos bloques, así que no se le pasa la revisión.
  const fallos = opts.kind === "anexo_salud"
    ? []
    : revisaRelleno({ presentes: names, textos: escritos, casillas: marcadas });

  // Aplanar deja los valores incrustados como contenido fijo: ya no son
  // campos editables, así que el documento firmado no se puede alterar.
  const helv = await pdf.embedFont(StandardFonts.Helvetica);
  form.updateFieldAppearances(helv);
  form.flatten();
  return { filled, fallos };
}

export async function buildSignedContractPdf(opts: SignedPdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(opts.template, { ignoreEncryption: true });
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const png = await pdf.embedPng(opts.signaturePng);

  const M = 56;
  const contentW = A4[0] - M * 2;

  // Datos DENTRO del documento, si la plantilla trae campos de formulario.
  let relleno: Relleno = { filled: 0, fallos: [] };
  try {
    relleno = await fillTemplateForm(pdf, opts);
  } catch (e) {
    // Nunca impedimos la firma por un problema al rellenar: caemos a la
    // página de datos, que conserva toda la información igualmente.
    console.error("[pdf] rellenar formulario", e);
    relleno = { filled: 0, fallos: [] };
  }
  const filledInPlace = relleno.filled;
  // Para quien llama: si el documento ha salido con huecos, se entera.
  opts.alRevisar?.(relleno.fallos, relleno.filled > 0);

  // ------ Página añadida con los DATOS (solo si no se pudieron incrustar) ------
  if (!filledInPlace) {
    let page = pdf.addPage(A4);
    let y = A4[1] - M;
    page.drawText("fitconaurena", { x: M, y, size: 16, font: bold, color: INK });
    page.drawRectangle({ x: M, y: y - 10, width: contentW, height: 2, color: BRAND });
    y -= 40;

    page.drawText(opts.kind === "anexo_salud" ? "Anexo de salud rellenado" : "Datos del contrato rellenados", {
      x: M, y, size: 18, font: bold, color: INK,
    });
    y -= 26;
    page.drawText(opts.title, { x: M, y, size: 10, font, color: MUTED });
    y -= 22;

    const addFieldPage = () => {
      page = pdf.addPage(A4);
      y = A4[1] - M;
      page.drawText("fitconaurena", { x: M, y, size: 12, font: bold, color: MUTED });
      y -= 24;
    };

    for (const f of opts.fields) {
      // Salto de página cuando queda poco espacio.
      if (y < M + 60) addFieldPage();

      // Etiqueta
      const labelLines: number = Math.max(1, Math.ceil(font.widthOfTextAtSize(f.label, 9) / contentW));
      const preLabelY = y;
      y = drawWrapped(page, f.label, { x: M, y, maxW: contentW, size: 9, font, color: MUTED, lineHeight: 12 });
      // Valor
      const val = display(f, opts.fieldValues[f.key]);
      y -= 2;
      y = drawWrapped(page, val, { x: M, y, maxW: contentW, size: 12, font: bold, color: INK, lineHeight: 15 });
      // Separador
      y -= 6;
      page.drawRectangle({ x: M, y, width: contentW, height: 0.6, color: rgb(0.88, 0.88, 0.88) });
      y -= 10;
      // Para evitar warning de variable no usada en despliegue
      void labelLines; void preLabelY;
    }
  }

  /* ------ ADENDA DE IMPAGO ------
   *
   * Lo que faltaba en el contrato: qué pasa si se deja de pagar. Va en el
   * documento firmado, justo antes de la firma, y el MISMO texto se le enseña
   * en pantalla encima del botón de firmar. Imprimirlo solo aquí no obligaría a
   * nada: nadie queda atado por lo que no ha podido leer.
   *
   * Depende de cómo pague, porque con Sequra la deuda no es nuestra.
   */
  const clausulas = opts.kind === "anexo_salud" ? [] : clausulasImpago(asText(opts.fieldValues.forma_pago));
  if (clausulas.length) {
    let page = pdf.addPage(A4);
    let y = A4[1] - M;

    page.drawText("fitconaurena", { x: M, y, size: 16, font: bold, color: INK });
    page.drawRectangle({ x: M, y: y - 10, width: contentW, height: 2, color: BRAND });
    y -= 44;
    page.drawText(TITULO_IMPAGO, { x: M, y, size: 13, font: bold, color: INK });
    y -= 18;
    y = drawWrapped(page, ENTRADILLA_IMPAGO, { x: M, y, maxW: contentW, size: 9, font, color: MUTED, lineHeight: 12 });
    y -= 14;

    clausulas.forEach((c, i) => {
      // Una cláusula no se parte entre dos páginas por la mitad del título: si
      // no cabe el encabezado más un par de líneas, empieza página nueva.
      if (y < M + 90) {
        page = pdf.addPage(A4);
        y = A4[1] - M;
        page.drawText("fitconaurena", { x: M, y, size: 12, font: bold, color: MUTED });
        y -= 30;
      }
      page.drawText(`${i + 1}. ${c.titulo}`, { x: M, y, size: 10.5, font: bold, color: INK });
      y -= 15;
      y = drawWrapped(page, c.texto, { x: M, y, maxW: contentW, size: 9.5, font, color: INK, lineHeight: 13 });
      y -= 12;
    });
  }

  // ------ Página final: FIRMA + metadatos ------
  {
    const page = pdf.addPage(A4);
    let y = A4[1] - M;

    page.drawText("fitconaurena", { x: M, y, size: 16, font: bold, color: INK });
    page.drawRectangle({ x: M, y: y - 10, width: contentW, height: 2, color: BRAND });
    y -= 48;

    page.drawText(opts.kind === "anexo_salud" ? "Anexo de salud firmado electrónicamente" : "Contrato firmado electrónicamente", {
      x: M, y, size: 18, font: bold, color: INK,
    });
    y -= 34;

    const row = (label: string, value: string) => {
      page.drawText(label, { x: M, y, size: 10, font, color: MUTED });
      page.drawText(value, { x: M + 130, y, size: 12, font: bold, color: INK });
      y -= 24;
    };

    row("Documento", opts.title);
    row("Firmante", opts.signerName);
    row("Email", opts.signerEmail);
    row("Fecha y hora", `${madridStamp(opts.signedAt)} (hora de Madrid)`);
    row("Versión", `v${opts.version}`);
    row("IP", opts.ip || "—");
    const ua = (opts.userAgent || "—").slice(0, 90);
    row("Dispositivo", ua);

    // La elección del Anexo II-A también en el certificado: así queda a la
    // vista sin tener que buscarla dentro del contrato, que es donde hará falta
    // si algún día hay que acreditarla.
    if (opts.kind !== "anexo_salud") {
      const eleccion = asText(opts.fieldValues.inicio_servicio);
      row(
        "Inicio del servicio",
        eleccion === OPCION_INMEDIATO ? "Opción 1 — Inicio inmediato solicitado"
          : eleccion === OPCION_DIFERIDO ? `Opción 2 — Diferido ${DIAS_DESISTIMIENTO} días`
          : "No consta",
      );
      row(
        "Pérdida del desistimiento",
        eleccion === OPCION_INMEDIATO
          ? (opts.fieldValues.reconoce_perdida === true ? "Aceptado" : "NO aceptado")
          : "No aplica",
      );
      // La forma de pago, a la vista en el certificado: es el primer dato que
      // se busca el día que hay que reclamar, y estaba en blanco en los 42
      // contratos firmados hasta enero de 2027.
      const formaPago = asText(opts.fieldValues.forma_pago);
      row("Forma de pago", FORMAS_PAGO.find((f) => f.value === formaPago)?.label ?? "No consta");
    }

    y -= 16;
    page.drawText("Firma:", { x: M, y, size: 10, font, color: MUTED });
    y -= 12;

    const boxW = 260;
    const boxH = 110;
    const scaled = png.scaleToFit(boxW - 16, boxH - 16);
    const boxY = y - boxH;
    page.drawRectangle({
      x: M, y: boxY, width: boxW, height: boxH,
      borderColor: rgb(0.85, 0.85, 0.85), borderWidth: 1,
    });
    page.drawImage(png, {
      x: M + (boxW - scaled.width) / 2,
      y: boxY + (boxH - scaled.height) / 2,
      width: scaled.width, height: scaled.height,
    });
    y = boxY - 28;

    const legal =
      "Documento firmado mediante firma electrónica simple (Reglamento eIDAS UE 910/2014). " +
      "La validez de la firma queda acreditada por el registro de identidad, fecha, hora, " +
      "dirección IP y datos rellenados por el firmante en el momento de la aceptación.";
    drawWrapped(page, legal, { x: M, y, maxW: contentW, size: 9, font, color: MUTED, lineHeight: 12 });
  }

  return pdf.save();
}
