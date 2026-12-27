/**
 * BUSCAR UNA CLIENTA.
 *
 * En el programa hay tres «Paula» y dos «Cristina». Por nombre no se
 * distinguen: lo único que no se repite es el correo, así que buscar por
 * correo no es una comodidad, es la única forma de llegar a la clienta
 * correcta. Un plan mandado a la Paula equivocada es un plan mandado a la
 * Paula equivocada.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { coincide, normalizar } from "../lib/buscar";

/** Tres Paulas, como en producción. */
const PAULAS = [
  { nombre: "Paula Alcaraz", email: "paulaalcaraz540@example.com" },
  { nombre: "Paula Medina", email: "paulamedinaber@example.com" },
  { nombre: "Paula Martín Quesada", email: "paumq17@example.com" },
  { nombre: "Begoña Lliso", email: "blliso2662@example.com" },
];

const busca = (q: string) => PAULAS.filter((c) => coincide(q, c.nombre, c.email));

test("por nombre salen las tres Paulas: por eso hace falta el correo", () => {
  assert.equal(busca("paula").length, 3);
});

test("el correo entero deja una sola", () => {
  const r = busca("paumq17@example.com");
  assert.equal(r.length, 1);
  assert.equal(r[0].nombre, "Paula Martín Quesada");
});

test("con la parte de delante del correo basta", () => {
  assert.deepEqual(busca("paumq17").map((c) => c.nombre), ["Paula Martín Quesada"]);
  assert.deepEqual(busca("alcaraz540").map((c) => c.nombre), ["Paula Alcaraz"]);
});

test("da igual cómo lo escriba el teclado del móvil", () => {
  // El teclado pone la primera en mayúscula sin preguntar.
  assert.equal(busca("Paumq17@Example.com").length, 1);
  assert.equal(busca("PAUMQ17@EXAMPLE.COM").length, 1);
});

test("los espacios que se cuelan al pegar un correo no estorban", () => {
  assert.equal(busca("  paumq17@example.com  ").length, 1);
});

test("un trozo del correo también vale: no hace falta escribirlo entero", () => {
  assert.equal(busca("medinaber").length, 1);
  assert.equal(busca("@example.com").length, 4, "el dominio lo tienen todas");
});

test("las tildes y la eñe no hacen falta para encontrarla", () => {
  assert.deepEqual(busca("begona").map((c) => c.nombre), ["Begoña Lliso"]);
  assert.deepEqual(busca("martin").map((c) => c.nombre), ["Paula Martín Quesada"]);
});

test("se puede mezclar nombre y correo en la misma búsqueda", () => {
  // Cada palabra se busca por separado y tienen que aparecer todas.
  assert.deepEqual(busca("paula paumq17").map((c) => c.nombre), ["Paula Martín Quesada"]);
  assert.equal(busca("paula blliso").length, 0, "no existe ninguna Paula con ese correo");
});

test("buscar nada las enseña a todas", () => {
  assert.equal(busca("").length, PAULAS.length);
  assert.equal(busca("   ").length, PAULAS.length);
});

test("una clienta sin nombre se encuentra igual por su correo", () => {
  // En producción hay una ficha sin `display_name`: si el buscador dependiera
  // del nombre, esa clienta sería imposible de encontrar.
  assert.equal(coincide("blliso2662", null, "blliso2662@example.com"), true);
  assert.equal(coincide("blliso2662", undefined, "blliso2662@example.com"), true);
});

test("normalizar quita acentos y mayúsculas, y nada más", () => {
  assert.equal(normalizar("Begoña ÁÉÍÓÚ"), "begona aeiou");
  assert.equal(normalizar("paumq17@example.com"), "paumq17@example.com");
});
