/**
 * Las pantallas de la clienta no esperan por el modelo.
 *
 * EL FALLO. «Mi entreno», una comida y su revisión llamaban a `leerPlan`
 * mientras se dibujaban. Si el plan ya estaba leído, sale de la base al
 * instante y no pasa nada. Pero si NO lo estaba, la pantalla se quedaba
 * esperando una llamada al modelo de hasta treinta segundos dentro de un
 * render que Vercel corta mucho antes: para ella, la pantalla no carga.
 *
 * Y no era un caso raro. La lectura se lanza al subir el plan, en segundo
 * plano, y esa lectura se moría por tiempo (seis veces en una semana).
 * Justo los planes que fallaban eran los que dejaban la pantalla colgada.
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

test("ninguna pantalla de la clienta espera a que se lea el plan", () => {
  for (const f of PANTALLAS) {
    const s = leer(f);
    assert.ok(!/await leerPlan\(/.test(s), `${f} espera por el modelo al dibujarse`);
    assert.match(s, /leerPlanSinBloquear\(/, `${f} debería usar la lectura que no bloquea`);
  }
});

test("y cada una sabe apañarse sin la lectura", () => {
  // Si no hubiera respaldo, no esperar sería dejarla con la pantalla vacía.
  assert.match(leer("app/miembros/entreno/page.tsx"), /diasDeRespaldo\(plan\.exercises\)/);
  assert.match(leer("app/miembros/checkins/page.tsx"), /aMano\.length > 0 \? aMano : delPdf/);
  assert.match(leer("app/miembros/comida/[comida]/page.tsx"), /leido\?\.estructura\?\.tipo === "nutricion" \? leido\.estructura : null/);
});

test("la lectura queda encargada para la próxima visita, no se tira", () => {
  const s = leer("lib/planes.ts");
  const i = s.indexOf("export function leerPlanSinBloquear");
  const cuerpo = s.slice(i, s.indexOf("\n}", i));
  assert.match(cuerpo, /lecturaGuardada\(plan\)/, "no reutiliza lo ya leído");
  assert.match(cuerpo, /waitUntil\(tarea\)/, "la lectura se perdería al congelarse la función");
});

test("el freno contra releer sin parar sigue en su sitio", () => {
  // Sin esto, cada visita suya volvería a pagar la lectura de un plan que no
  // se deja leer. El freno es `contenido_at`.
  const s = leer("lib/planes.ts");
  assert.match(s, /if \(plan\.contenido_at\) return VACIO;/);
  assert.match(s, /marcaIlegible/);
});
