/**
 * ELEGIR UNA CLIENTA ESCRIBIENDO.
 *
 * El selector tiene un campo de texto, y eso da miedo por un motivo concreto:
 * si lo tecleado llegara a ser el destino, se podría mandar un plan —o apuntar
 * un cobro— a un correo que no es de nadie. No pasa: lo que se escribe SOLO
 * filtra, y hacia fuera sale siempre un correo sacado de la lista.
 *
 * Esta prueba vigila justo eso, que es lo que antes garantizaba un `<select>`.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { coincide } from "../lib/buscar";

const fuente = readFileSync(
  join(import.meta.dirname ?? ".", "..", "components/SelectorClienta.tsx"), "utf8");

test("lo que sale hacia fuera no es lo tecleado", () => {
  // `onChange` solo se llama desde `elegir`, y a `elegir` solo se le dan
  // correos de la lista o la cadena vacía.
  const llamadas = fuente.match(/onChange\(([^)]*)\)/g) ?? [];
  assert.deepEqual(llamadas, ["onChange(email)"], "onChange se llama desde más de un sitio");

  const elegir = fuente.match(/elegir\(([^)]*)\)/g) ?? [];
  const permitidas = new Set(['elegir("")', "elegir(c.email)", "elegir(visibles[0].email)"]);
  for (const l of elegir) {
    if (l === "elegir(email: string)") continue;   // la propia definición
    assert.ok(permitidas.has(l), `a elegir() se le pasa algo que no es un correo de la lista: ${l}`);
  }
});

test("el texto tecleado no se guarda en ningún sitio: solo filtra", () => {
  assert.match(fuente, /clientas\.filter\(\(c\) => coincide\(texto, c\.nombre, c\.email\)\)/);
  assert.doesNotMatch(fuente, /onChange\(texto\)/);
});

test("filtra por nombre y por correo, que es para lo que se hizo", () => {
  const lista = [
    { nombre: "Paula Alcaraz", email: "paulaalcaraz540@example.com" },
    { nombre: "Paula Medina", email: "paulamedinaber@example.com" },
  ];
  const filtra = (q: string) => lista.filter((c) => coincide(q, c.nombre, c.email));
  assert.equal(filtra("paula").length, 2);
  assert.deepEqual(filtra("medinaber").map((c) => c.nombre), ["Paula Medina"]);
});

test("el correo se enseña siempre, que es lo que distingue a las tres Paulas", () => {
  // Tanto en la lista de resultados como una vez elegida.
  assert.match(fuente, /\{c\.email\}/);
  assert.match(fuente, /\{elegida\.email\}/);
});

test("el teclado del móvil no corrige ni pone mayúsculas en un correo", () => {
  assert.match(fuente, /autoCapitalize="none"/);
  assert.match(fuente, /autoCorrect="off"/);
});
