/**
 * Las pantallas de la clienta se apañan SIN lectura del plan.
 *
 * Antes esto era un problema de tiempo: «Mi entreno», una comida y su revisión
 * llamaban al modelo mientras se dibujaban y la pantalla se quedaba colgada
 * treinta segundos. Ya no: los planes no se leen con IA.
 *
 * Pero el respaldo que se puso entonces es ahora lo PRINCIPAL, no el plan B.
 * Un plan nuevo no se lee, así que estas tres pantallas se dibujan sin lectura
 * siempre: enseñan el archivo del plan y la lista que escribió la coach. Si
 * alguien se carga ese respaldo, la clienta se queda con la pantalla vacía, y
 * esta vez sin aviso, porque ya no hay nada que llegue tarde.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(import.meta.dirname ?? ".", "..");
const leer = (f: string) => readFileSync(join(raiz, f), "utf8");

const PANTALLAS = [
  "app/miembros/entreno/page.tsx",
  "app/miembros/comida/[comida]/page.tsx",
  "app/miembros/checkins/page.tsx",
];

test("ninguna pantalla de la clienta espera por nada al dibujarse", () => {
  for (const f of PANTALLAS) {
    const s = leer(f);
    // `lecturaGuardada` no espera: mira lo que hay en la fila y vuelve.
    assert.ok(!/await leerPlan\(/.test(s), `${f} espera por una lectura al dibujarse`);
    assert.ok(!/leerPlanSinBloquear\(/.test(s), `${f} usa una función que ya no existe`);
    assert.match(s, /lecturaGuardada\(/, `${f} debería leer solo lo ya guardado`);
  }
});

test("y cada una sabe apañarse sin la lectura", () => {
  // ESTO ES LO QUE VE AHORA UNA CLIENTA CON UN PLAN NUEVO. Sin respaldo, la
  // pantalla se queda en blanco.
  assert.match(leer("app/miembros/entreno/page.tsx"), /diasDeRespaldo\(plan\.exercises\)/);
  assert.match(leer("app/miembros/checkins/page.tsx"), /aMano\.length > 0 \? aMano : delPdf/);
  assert.match(leer("app/miembros/comida/[comida]/page.tsx"), /leido\?\.estructura\?\.tipo === "nutricion" \? leido\.estructura : null/);
});

test("la distinción entre «sin lectura» y «lectura vacía» sigue en pie", () => {
  // Son casos distintos para quien pinta: `null` es que nunca se leyó —lo
  // normal desde que se quitó la IA— y la lectura vacía, que se intentó en su
  // día y ese archivo no se dejó entender. Las dos acaban enseñando el
  // archivo, pero la decisión vive en un solo sitio.
  const s = leer("lib/planes.ts");
  assert.match(s, /if \(plan\.contenido_at\) return VACIO;/);
  assert.match(s, /return null;/);
});
