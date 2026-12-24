/**
 * ESCRIBIR LA FECHA A MANO.
 *
 * Los huecos de fecha eran el calendario del móvil: para firmar el contrato
 * había que pasar la ruleta año a año hasta 1985. Ahora se teclean, y eso trae
 * dos riesgos que estas pruebas cubren:
 *
 *  1. QUE SE GUARDE UN DÍA DISTINTO DEL QUE ELLA HA ESCRITO. `new Date` acepta
 *     el 31 de febrero y devuelve el 3 de marzo sin rechistar. En un contrato
 *     firmado y en una fecha de nacimiento eso no es un detalle.
 *  2. QUE NO SE PUEDA BORRAR. Si la barra se pusiera sola detrás de dos
 *     cifras, al borrar volvería a aparecer y el campo se quedaría atascado.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { aISO, alEscribir, aviso, completa, deISO } from "../lib/fecha-texto";

test("las barras se ponen solas según teclea", () => {
  assert.equal(alEscribir("0"), "0");
  assert.equal(alEscribir("01"), "01");
  assert.equal(alEscribir("015"), "01/5");
  assert.equal(alEscribir("0105"), "01/05");
  assert.equal(alEscribir("01051"), "01/05/1");
  assert.equal(alEscribir("01051990"), "01/05/1990");
});

test("se puede borrar: la barra no vuelve a aparecer sola", () => {
  // Teclea «01/5», borra la cifra y se queda «01/». Si de ahí saliera otra vez
  // «01/», el siguiente borrado no haría nada y el hueco quedaría atascado.
  assert.equal(alEscribir("01/"), "01");
  assert.equal(alEscribir("01/05/"), "01/05");
});

test("lo que sobra se ignora: letras, barras de más y una novena cifra", () => {
  assert.equal(alEscribir("01//05//1990"), "01/05/1990");
  assert.equal(alEscribir("1 de mayo"), "1", "las letras no cuentan: ahí solo hay una cifra");
  assert.equal(alEscribir("010519901"), "01/05/1990");
});

test("pegar una fecha copiada de otro sitio no se convierte en basura", () => {
  // Sin esto, pegar «1990-05-01» daría las cifras 19900501 y saldría «19/90/0501».
  assert.equal(alEscribir("1990-05-01"), "01/05/1990");
});

test("de lo que ella escribe a lo que se guarda", () => {
  assert.equal(aISO("01/05/1990"), "1990-05-01");
  assert.equal(aISO("1/5/1990"), null, "sin las ocho cifras no hay fecha");
  assert.equal(aISO("31/12/2026"), "2026-12-31");
});

test("una fecha a medias no se guarda", () => {
  for (const t of ["", "0", "01", "01/0", "01/05", "01/05/19"]) {
    assert.equal(aISO(t), null, `«${t}» no debería dar fecha`);
    assert.equal(completa(t), false);
  }
});

test("el 31 de febrero no existe, y no se guarda como 3 de marzo", () => {
  // `new Date(Date.UTC(2026, 1, 31))` devuelve el 3 de marzo tan tranquilo.
  assert.equal(aISO("31/02/2026"), null);
  assert.equal(aISO("31/04/2026"), null);
  assert.equal(aISO("00/05/1990"), null);
  assert.equal(aISO("32/05/1990"), null);
  assert.equal(aISO("01/13/1990"), null);
  assert.equal(aISO("01/00/1990"), null);
});

test("los años bisiestos se respetan", () => {
  assert.equal(aISO("29/02/2024"), "2024-02-29");
  assert.equal(aISO("29/02/2023"), null);
  assert.equal(aISO("29/02/2000"), "2000-02-29", "2000 sí fue bisiesto");
  assert.equal(aISO("29/02/1900"), null, "1900 no lo fue");
});

test("un año imposible es una errata, no una fecha", () => {
  assert.equal(aISO("01/05/0199"), null);
  assert.equal(aISO("01/05/9199"), null);
});

test("de lo guardado a lo que ella lee", () => {
  assert.equal(deISO("1990-05-01"), "01/05/1990");
  assert.equal(deISO(""), "");
  assert.equal(deISO(null), "");
  assert.equal(deISO("1990-5-1"), "", "solo el formato exacto que guarda la base de datos");
});

test("ida y vuelta sin perder nada", () => {
  for (const iso of ["1985-03-17", "2026-12-31", "2024-02-29", "1900-01-01"]) {
    assert.equal(aISO(deISO(iso)), iso);
  }
});

test("no se le avisa de nada mientras todavía está escribiendo", () => {
  // Decirle «esa fecha no existe» cuando va por «01/0» es gritarle por algo
  // que aún no ha terminado de teclear.
  assert.equal(aviso("01/0"), null);
  assert.equal(aviso(""), null);
  assert.equal(aviso("31/02/2026"), "Esa fecha no existe. Revísala.");
  assert.equal(aviso("01/05/1990"), null);
});

test("el aviso respeta los topes de la fecha de nacimiento", () => {
  const topes = { min: "1920-01-01", max: "2010-12-31" };
  assert.equal(aviso("01/05/1990", topes), null);
  assert.match(String(aviso("01/05/1910", topes)), /antigua/);
  assert.match(String(aviso("01/05/2020", topes)), /reciente/);
});
