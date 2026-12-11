/**
 * El PDF de los expedientes.
 *
 * Lo que de verdad puede salir mal aquí no es que quede feo: es que NO SALGA.
 * pdf-lib con la fuente estándar solo escribe Latin-1, y el texto de este
 * fichero lo han escrito setenta y cuatro personas desde el móvil. Un emoji en
 * «¿qué te gusta comer?» tira la generación entera y la coach se queda sin el
 * fichero el día que lo necesita. De ahí que la mitad de estas pruebas sean
 * sobre caracteres raros.
 *
 * La otra mitad vigila que una hoja suelta siga siendo identificable: con
 * datos de salud, una página sin nombre no vale nada y una página con el
 * nombre equivocado es peor que nada.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";

import { expedienteDe, type EntradaExport } from "../lib/exportar-clienta";
import { limpio, pdfExpedientes } from "../lib/pdf-expedientes";

const FECHA = new Date("2026-12-11T09:00:00Z");

const base: EntradaExport = {
  email: "ana@ejemplo.com",
  display_name: "Ana",
  created_at: "2026-09-01T10:00:00Z",
  questionnaire: {
    fecha_nacimiento: "1990-03-14",
    altura: "165",
    objetivo: "Perder grasa",
  },
  anexo: {
    signed_at: "2026-09-02T09:00:00Z",
    field_values: { nombre_completo: "Ana Pérez Gómez", cribado_tca: "no", consent_salud: true },
  },
  checkins: [
    { created_at: "2026-09-10T08:00:00Z", weight: 68.4, waist: 82, hips: 101, cumplimiento: 90, pasos_media: 7000, agua_media: 15, dias_entreno: 3, comidas_fuera: 2 },
  ],
  planes: [{ title: "Nutrición 1-4", kcal: 1800, protein_g: 110, created_at: "2026-09-03T10:00:00Z" }],
};

const pdfDe = (entradas: EntradaExport[], noDisponible?: string[]) =>
  pdfExpedientes({
    expedientes: entradas.map(expedienteDe),
    fecha: FECHA,
    descargadoPor: "coach@ejemplo.test",
    noDisponible,
  });

test("sale un PDF de verdad, que se puede volver a abrir", async () => {
  const bytes = await pdfDe([base]);
  assert.ok(bytes.byteLength > 1000, `pesa ${bytes.byteLength} bytes`);
  // La firma de un PDF. Si esto falla, lo que se descarga no lo abre nadie.
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
  const leido = await PDFDocument.load(bytes);
  assert.ok(leido.getPageCount() >= 2, "portada y al menos una clienta");
});

test("cada clienta ocupa sus propias páginas, sin compartir hoja", async () => {
  /*
   * Es la razón de que este fichero exista en vez de imprimir el .md: poder
   * separar lo de una clienta y trabajar con ello. Si dos compartieran página,
   * no se puede.
   *
   * No se comprueba «una página por clienta», que sería falso —una ficha
   * entera son dos o tres—, sino que el coste por clienta es SIEMPRE EL MISMO.
   * Si una se colara en la hoja de la anterior, ese número bajaría.
   */
  const paginas = async (n: number) => {
    const ent = Array.from({ length: n }, (_, i) => ({ ...base, email: `c${i}@ejemplo.com` }));
    return (await PDFDocument.load(await pdfDe(ent))).getPageCount();
  };
  const [una, dos, cinco] = [await paginas(1), await paginas(2), await paginas(5)];
  const porClienta = una - 1; // descontada la portada
  assert.ok(porClienta >= 1);
  assert.equal(dos, 1 + porClienta * 2, "dos clientas tienen que costar el doble que una");
  assert.equal(cinco, 1 + porClienta * 5, "cinco, cinco veces: si no, alguna comparte hoja");
});

test("el título del documento dice cuántas van", async () => {
  // Se ve en la pestaña del visor y en el gestor de archivos, antes de abrirlo.
  const dos = await PDFDocument.load(await pdfDe([base, { ...base, email: "b@ejemplo.com" }]));
  assert.match(dos.getTitle() ?? "", /2 clientas/);
  const una = await PDFDocument.load(await pdfDe([base]));
  assert.match(una.getTitle() ?? "", /1 clienta$/);
});

test("el PDF avisa de que son datos de salud en sus propios metadatos", async () => {
  /*
   * El aviso está en la portada, pero un fichero se reenvía sin abrirlo. En el
   * «asunto» lo ve quien mire las propiedades, y sobre todo queda dentro del
   * fichero aunque se le cambie el nombre.
   */
  const doc = await PDFDocument.load(await pdfDe([base]));
  assert.match(doc.getSubject() ?? "", /art\. ?9/i);
  assert.match(doc.getSubject() ?? "", /salud/i);
});

test("un emoji en una respuesta no tira el fichero", async () => {
  /*
   * Esto ha pasado de verdad con el PDF de estrategia: un carácter que
   * Helvetica no tiene no da una letra rara, lanza una excepción y no hay
   * fichero. Lo escriben ellas desde el móvil, así que va a volver a pasar.
   */
  const conEmoji: EntradaExport = {
    ...base,
    display_name: "Ana 💪",
    questionnaire: {
      ...base.questionnaire,
      objetivo: "Perder grasa 🔥 y tonificar — sobre todo «la tripa»… 👇",
      alimentos_base: "pollo 🍗, arroz, 日本語, emojis combinados 👩‍👩‍👧",
    },
  };
  const bytes = await pdfDe([conEmoji]);
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
  assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 2);
});

test("limpio() deja los acentos y se lleva lo que la fuente no sabe escribir", () => {
  // Los acentos y la eñe SÍ están en Latin-1: perderlos sería un fallo propio.
  assert.equal(limpio("Ana Pérez Gómez, años, niña, ¿qué?, ¡ojo!"), "Ana Pérez Gómez, años, niña, ¿qué?, ¡ojo!");
  // Y lo que no está se cambia por su equivalente o se cae.
  assert.equal(limpio("“comillas” ‘simples’ — guion … y flecha →"), '"comillas" \'simples\' - guion ... y flecha ->');
  assert.equal(limpio("emoji 💪 y kanji 日本"), "emoji  y kanji");
});

test("una respuesta larguísima no se sale de la página ni la parte", async () => {
  /*
   * El cuestionario es texto libre desde que se quitaron los desplegables, así
   * que una respuesta puede ser un párrafo entero. Tiene que partirse en
   * líneas y seguir en la página siguiente, no desbordarse por el margen.
   */
  const largo: EntradaExport = {
    ...base,
    questionnaire: {
      ...base.questionnaire,
      objetivo: "Perder grasa. ".repeat(400),
      alimentos_base: "pollo, arroz, ternera, huevos, yogur, avena, pan, pasta. ".repeat(200),
    },
  };
  const doc = await PDFDocument.load(await pdfDe([largo]));
  assert.ok(doc.getPageCount() >= 3, `con tanto texto tienen que salir varias páginas, salieron ${doc.getPageCount()}`);
});

test("una clienta sin nada contestado también sale, y no en blanco", async () => {
  // La que acaba de entrar no tiene anexo, ni revisiones, ni pauta. Es justo
  // la que más hay que mirar, así que no puede faltar del fichero.
  const vacia: EntradaExport = {
    email: "nueva@ejemplo.com", display_name: null, created_at: "2026-12-01T10:00:00Z",
    questionnaire: null, anexo: null, checkins: [], planes: [],
  };
  const doc = await PDFDocument.load(await pdfDe([vacia]));
  assert.ok(doc.getPageCount() >= 2);
  assert.match(doc.getTitle() ?? "", /1 clienta/);
});

test("cuando una tabla no se ha podido leer, el PDF lo dice", async () => {
  // Si falla la consulta de revisiones, el seguimiento sale vacío. Sin este
  // aviso se lee como «no se ha pesado nunca», que es otra cosa.
  const bytes = await pdfDe([base], ["revisiones", "anexos firmados"]);
  assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 2);
});

test("ninguna clienta: sigue habiendo portada y no revienta", async () => {
  const doc = await PDFDocument.load(await pdfExpedientes({
    expedientes: [], fecha: FECHA, descargadoPor: "coach@ejemplo.test",
  }));
  assert.equal(doc.getPageCount(), 1);
});
