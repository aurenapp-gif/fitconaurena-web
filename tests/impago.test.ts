/*
 * LA ADENDA DE IMPAGO
 *
 * El contrato decía cuánto se paga y cómo, y no decía NADA de qué pasa si se
 * deja de pagar: ni plazo para ponerse al día, ni intereses, ni que las cuotas
 * pendientes vencen de golpe, ni que la deuda puede acabar en un fichero de
 * morosidad o en manos de una empresa de recobro.
 *
 * Estas pruebas vigilan las dos cosas que pueden dejarla en nada:
 *
 *  1. QUE SE LEA ANTES DE FIRMAR. Imprimir las cláusulas solo en el PDF que se
 *     genera al final no obliga a nadie: no se queda atado por lo que no ha
 *     podido leer. Por eso el mismo texto tiene que salir en la pantalla, y por
 *     eso se comprueba que pantalla y PDF beben de la misma fuente.
 *  2. QUE EL REQUERIMIENTO PREVIO VAYA SIEMPRE DELANTE. Sin requerimiento de
 *     pago por escrito, meter a alguien en ASNEF infringe el artículo 20 de la
 *     Ley Orgánica 3/2018, y la sanción es mayor que la deuda que se intentaba
 *     cobrar. No es una cláusula más: es la que hace legal a la siguiente.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PAGO_CUOTAS, PAGO_FINANCIACION, PAGO_UNICO } from "../lib/contract";
import {
  DIAS_REQUERIMIENTO, ENTRADILLA_IMPAGO, PUNTOS_DEMORA, TITULO_IMPAGO, clausulasImpago,
} from "../lib/impago";

const raiz = join(import.meta.dirname ?? ".", "..");
const leer = (f: string) => readFileSync(join(raiz, f), "utf8");

const titulos = (forma: string | null) => clausulasImpago(forma).map((c) => c.titulo);

test("las tres formas de pago llevan su adenda", () => {
  [PAGO_UNICO, PAGO_FINANCIACION, PAGO_CUOTAS].forEach((f) => {
    assert.ok(clausulasImpago(f).length >= 6, `${f} se ha quedado sin cláusulas`);
  });
});

test("sin forma de pago no se inventa ninguna condición", () => {
  // Antes que imprimir condiciones de impago que no sabemos si le tocan,
  // ninguna. Y sin forma de pago el contrato ni siquiera llega a firmarse.
  assert.deepEqual(clausulasImpago(null), []);
  assert.deepEqual(clausulasImpago(""), []);
  assert.deepEqual(clausulasImpago("bizum"), []);
});

test("EL REQUERIMIENTO PREVIO VA ANTES QUE EL FICHERO DE MOROSIDAD", () => {
  // Es lo que hace legal la inclusión en ASNEF. Si algún día alguien reordena
  // las cláusulas, esta prueba salta.
  [PAGO_UNICO, PAGO_FINANCIACION, PAGO_CUOTAS].forEach((f) => {
    const t = titulos(f);
    const req = t.indexOf("Requerimiento previo");
    const fichero = t.indexOf("Ficheros de solvencia patrimonial");
    assert.ok(req >= 0, `${f} se ha quedado sin requerimiento previo`);
    assert.ok(fichero > req, `en ${f} el fichero de morosidad va antes que el requerimiento`);
  });
});

test("el requerimiento da un plazo de verdad y lo dice", () => {
  const req = clausulasImpago(PAGO_CUOTAS).find((c) => c.titulo === "Requerimiento previo");
  assert.ok(req);
  assert.match(req.texto, new RegExp(`${DIAS_REQUERIMIENTO} días naturales`));
  assert.match(req.texto, /por escrito/);
  assert.match(req.texto, /condición previa/);
});

test("a plazos, el impago de una cuota vence todas las demás", () => {
  const t = titulos(PAGO_CUOTAS);
  assert.ok(t.includes("Vencimiento anticipado"));
  const venc = clausulasImpago(PAGO_CUOTAS).find((c) => c.titulo === "Vencimiento anticipado");
  // Solo DESPUÉS del requerimiento: vencer de golpe sin avisar no se sostiene
  // frente a una consumidora.
  assert.match(String(venc?.texto), /Transcurrido el plazo del requerimiento/);
});

test("en pago único no hay cuotas que vencer", () => {
  assert.ok(!titulos(PAGO_UNICO).includes("Vencimiento anticipado"));
  // Pero sí cubre el pago que se revoca o se devuelve después.
  assert.match(String(clausulasImpago(PAGO_UNICO)[0].texto), /revocado o devuelto/);
});

test("CON SEQURA SE DICE QUE LA DEUDA NO ES NUESTRA", () => {
  // Reclamar una cuota que cobra Sequra sería reclamar dos veces lo mismo.
  const primera = clausulasImpago(PAGO_FINANCIACION)[0];
  assert.match(primera.texto, /FITCON no las cobra ni las reclama/);
  // Y se cubre el caso en que la financiación decaiga y la deuda vuelva.
  assert.ok(titulos(PAGO_FINANCIACION).includes("Si la financiación decae"));
});

test("el interés de demora está puesto, y es moderado", () => {
  // Frente a una consumidora, un interés desproporcionado se tumba entero y
  // deja la deuda sin intereses de ninguna clase.
  assert.ok(PUNTOS_DEMORA > 0 && PUNTOS_DEMORA <= 4);
  const int = clausulasImpago(PAGO_UNICO).find((c) => c.titulo === "Intereses de demora");
  assert.match(String(int?.texto), /interés legal del dinero/);
});

test("el día de cargo del fraccionado resuelve los meses cortos", () => {
  // El alta puede caer un 31, y febrero no lo tiene. Si el contrato no dice qué
  // pasa entonces, la cuota no tiene fecha cierta.
  const primera = clausulasImpago(PAGO_CUOTAS)[0];
  assert.match(primera.texto, /mismo día de cada mes en que se formalizó el alta/);
  assert.match(primera.texto, /último día del mes/);
});

test("SE LEE ANTES DE FIRMAR, no solo en el PDF", () => {
  const pantalla = leer("components/ContractSign.tsx");
  assert.match(pantalla, /clausulasImpago\(item\.formaPago\)/, "la pantalla no enseña la adenda");
  assert.match(pantalla, /TITULO_IMPAGO/);
  // Y la casilla de aceptar la nombra, para que no se firme «sin haberla visto».
  assert.match(pantalla, /adenda de impago que aparece arriba/);

  const pdf = leer("lib/pdf.ts");
  assert.match(pdf, /clausulasImpago\(asText\(opts\.fieldValues\.forma_pago\)\)/, "el PDF no la imprime");
  // Las dos la sacan del MISMO sitio: una copia a mano se quedaría vieja.
  assert.match(pantalla, /from "@\/lib\/impago"/);
  assert.match(pdf, /from "@\/lib\/impago"/);
});

test("el anexo de salud no lleva adenda de impago", () => {
  // No cobra nada: meterle cláusulas de deuda solo confundiría sobre qué firma.
  assert.match(leer("components/ContractSign.tsx"), /item\.kind === "anexo_salud" \? \[\] : clausulasImpago/);
  assert.match(leer("lib/pdf.ts"), /opts\.kind === "anexo_salud" \? \[\] : clausulasImpago/);
});

test("el texto se puede escribir con la tipografía del PDF", () => {
  /*
   * Helvetica solo escribe Latin-1. Las vocales acentuadas y la ñ entran; la
   * raya, las comillas tipográficas y el símbolo del euro, no. Un carácter de
   * esos no da error: sale un hueco o un símbolo raro en medio de una cláusula
   * legal, y nadie lo ve hasta que el contrato está firmado.
   */
  const todo = [TITULO_IMPAGO, ENTRADILLA_IMPAGO]
    .concat([PAGO_UNICO, PAGO_FINANCIACION, PAGO_CUOTAS].flatMap((f) =>
      clausulasImpago(f).flatMap((c) => [c.titulo, c.texto])))
    .join(" ");
  const fuera = todo.split("").filter((c) => c.charCodeAt(0) > 255);
  assert.deepEqual(fuera, [], `caracteres que el PDF no sabe escribir: ${fuera.join("")}`);
});

test("y está escrito en español, con sus tildes", () => {
  // Un contrato sin tildes parece redactado por una máquina, y lo que parece
  // descuidado se discute más.
  const todo = [PAGO_UNICO, PAGO_FINANCIACION, PAGO_CUOTAS]
    .flatMap((f) => clausulasImpago(f).map((c) => c.texto)).join(" ");
  ["artículo", "reclamación", "días", "interés", "podrá"].forEach((palabra) => {
    assert.ok(todo.includes(palabra), `falta la forma acentuada de «${palabra}»`);
  });
  assert.ok(!/\barticulo\b|\breclamacion\b|\bsuspension\b/.test(todo), "han quedado palabras sin tilde");
});
