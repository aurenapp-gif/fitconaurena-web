/**
 * Lo que sale para apuntar el peso en la revisión.
 *
 * EL FALLO. A una clienta le salían los ESTIRAMIENTOS para rellenar el peso, y
 * no los ejercicios. La lista sale del PDF ya leído, y un plan trae dentro el
 * calentamiento, los estiramientos y el cardio como un ejercicio más: entraban
 * todos, en el orden del papel, y como la lista se corta a los cuarenta, lo
 * primero que veía —a veces lo único— eran los estiramientos.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { llevaPeso } from "../lib/entreno";

const leer = (f: string) => readFileSync(join(import.meta.dirname ?? ".", "..", f), "utf8");

test("los estiramientos y la movilidad no piden peso", () => {
  for (const n of [
    "Estiramiento de isquiotibiales",
    "ESTIRAMIENTOS finales",
    "Movilidad de cadera",
    "Movilización torácica",
    "Calentamiento 10 min",
    "Warm up",
    "Vuelta a la calma",
    "Foam roller cuádriceps",
    "Respiración diafragmática",
  ]) {
    assert.equal(llevaPeso(n), false, `«${n}» no debería pedir peso`);
  }
});

test("el cardio tampoco", () => {
  for (const n of ["Cardio 20 min", "Caminar 30 min", "Cinta inclinada", "Bicicleta estática", "Elíptica", "HIIT 15 min", "Comba"]) {
    assert.equal(llevaPeso(n), false, `«${n}» no debería pedir peso`);
  }
});

test("los ejercicios de verdad sí, con tilde o sin ella", () => {
  for (const n of [
    "Sentadilla búlgara",
    "Hip thrust",
    "Press banca",
    "Remo con barra",
    "Peso muerto rumano",
    "Curl de bíceps",
    "Elevaciones laterales",
    "Jalón al pecho",
  ]) {
    assert.equal(llevaPeso(n), true, `«${n}» sí debería pedir peso`);
  }
});

test("ante la duda se queda: plancha, core y abdominales son ejercicios", () => {
  // Son con el propio peso, pero ella puede querer apuntar el tiempo o las
  // repeticiones. Quitarlos sería peor que dejarlos.
  for (const n of ["Plancha frontal", "Core anti-rotación", "Abdominales en V"]) {
    assert.equal(llevaPeso(n), true, `«${n}» no se debería quitar`);
  }
});

test("la revisión filtra la lista del PDF", () => {
  const s = leer("app/miembros/checkins/page.tsx");
  assert.match(s, /\.filter\(llevaPeso\)/, "la lista del PDF entra sin filtrar");
});

test("si la coach escribió la lista a mano, esa manda", () => {
  // Es el arreglo inmediato cuando el papel se lee raro: la escribe y listo.
  const s = leer("app/miembros/checkins/page.tsx");
  assert.match(s, /aMano\.length > 0 \? aMano : delPdf/, "el PDF sigue mandando sobre lo que escribió ella");
});
