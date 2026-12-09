/**
 * Lo que la clienta ve en el menú, decidido con los números de 30 días sobre
 * 34 clientas activas:
 *
 *   abrir el plan  28 clientas · 859 veces
 *   revisión       26 · 40
 *   hábitos        17 · 244
 *   ENTRENAR        7 · 37      ← 18 tienen plan legible y nunca han entrenado
 *   FitAI           2 · 2       ← era lo más caro por uso; ya no existe
 *   herramientas    0 · 0       ← ya no existe
 *   llamada         0 · 0
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const shell = readFileSync(join(import.meta.dirname ?? ".", "..", "components/AppShell.tsx"), "utf8");
const pestanas = shell.slice(shell.indexOf("const PESTANAS"), shell.indexOf("const RESTO"));
// Hasta donde empieza lo de la coach, que ahora va agrupado y nombra los
// mismos destinos: sin este corte, lo suyo contaría como «lo de ella».
const resto = shell.slice(shell.indexOf("const RESTO"), shell.indexOf("type ItemCoach ="));

test("entrenar está en la barra, no escondido tras «Más»", () => {
  // Abren el plan 859 veces al mes y entrenan 37. Lo que hacen a diario
  // estaba en la barra; lo que queremos que hagan, a dos toques.
  assert.match(pestanas, /href: "\/miembros\/entreno"/);
  assert.doesNotMatch(resto, /href: "\/miembros\/entreno"/);
});

test("la barra son cinco, y las cinco son cosas que hace ella", () => {
  /*
   * Cinco es el máximo que cabe sin apretujarse en un móvil de 390 px, y
   * ahora son cinco justas porque los Avisos se han ido a la campana de la
   * cabecera: eran lo único que había detrás de «Más» para una clienta, y era
   * lo único de la barra que no hace ella sino que recibe.
   */
  const n = (pestanas.match(/href: "/g) ?? []).length;
  assert.equal(n, 5, `la barra tiene ${n} y debería tener 5`);
  for (const r of ["/miembros", "/miembros/perfil", "/miembros/entreno", "/miembros/formacion", "/miembros/checkins"]) {
    assert.ok(pestanas.includes(`href: "${r}"`), `falta ${r} en la barra`);
  }
});

test("a la coach se le quita «Mi entreno» para dejarle «Más»", () => {
  // Ella tiene diez secciones detrás de «Más», así que necesita ese botón y
  // solo le caben cuatro pestañas. La que sobra es la única que no es suya:
  // no entrena aquí.
  assert.match(shell, /const SIN_ENTRENO = \(i: Item\) => i\.href !== "\/miembros\/entreno";/);
  assert.match(shell, /const pestanas = admin \? PESTANAS\.filter\(SIN_ENTRENO\) : PESTANAS;/);
  // Y no se le pierde: está en su grupo «Tuyo», que sale en la hoja y en la
  // barra de escritorio.
  const coach = shell.slice(shell.indexOf("const GRUPOS_COACH"), shell.indexOf("/** Las mismas entradas"));
  assert.match(coach, /href: "\/miembros\/entreno"/);
});

test("no se le ofrece lo que no usa nadie", () => {
  // Primero se dejaron de ofrecer; en diciembre de 2026 se borraron del todo.
  // Esto vigila el menú; que no quede un enlace suelto en ninguna otra parte
  // lo comprueba «las secciones retiradas no se enlazan desde ninguna parte».
  for (const r of ["/miembros/fitai", "/miembros/herramientas"]) {
    assert.doesNotMatch(pestanas + resto, new RegExp(`href: "${r}"`), `${r} no debería estar en el menú`);
  }
});

test("los avisos siguen alcanzables: campana en la cabecera", () => {
  /*
   * Es lo único que no hace ella sino que recibe, y le llega al móvil como
   * notificación: no necesita ir a buscarlo. Pero tiene que poder, y desde
   * cualquier pantalla —por eso la campana va en la cabecera y no en una
   * pestaña, que es lo que ha dejado sitio a Formación.
   */
  assert.match(resto, /href: "\/miembros\/comunicados"/, "los avisos ya no están en la barra lateral");
  assert.match(shell, /href="\/miembros\/comunicados"[\s\S]{0,120}aria-label="Avisos"/, "falta la campana de la cabecera");
});

test("la campana no promete un número que no sabemos", () => {
  // No se guarda qué comunicados ha abierto, así que un «3» sería inventado.
  const cabecera = shell.slice(shell.indexOf("MÓVIL: la marca"), shell.indexOf("MÓVIL: barra de pestañas"));
  assert.doesNotMatch(cabecera, /\bbadge\b|sin leer|noLeidos/i);
});
