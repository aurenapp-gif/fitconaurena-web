/**
 * Un contrato que nadie puede firmar no puede cerrar la app entera.
 *
 * EL ATASCO. Un contrato pendiente manda a la clienta a /miembros/contrato.
 * Esa pantalla se salta los pendientes cuya plantilla ya no existe, así que no
 * le enseñaba nada que firmar; y el botón de «Ir al área privada» la devolvía
 * a /miembros, que la mandaba otra vez al contrato. Un bucle del que no se
 * sale, con todo el programa cerrado por un documento fantasma.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const leer = (f: string) => readFileSync(join(import.meta.dirname ?? ".", "..", f), "utf8");
const guard = leer("lib/guard.ts");
const pagina = leer("app/miembros/contrato/page.tsx");

test("la puerta no cuenta contratos cuya plantilla ya no existe", () => {
  assert.match(guard, /select=id,template_id/, "sin el template_id no se puede saber si la plantilla existe");
  assert.match(guard, /"contract_templates",/, "no comprueba qué plantillas siguen vivas");
  assert.match(guard, /pendingContracts: exempt \? 0 : pendientes/, "sigue contando los pendientes en bruto");
});

test("si la consulta de plantillas falla, no se abre la puerta por error", () => {
  // Un fallo pasajero no debe dejar entrar sin firmar: solo cuenta menos
  // cuando se ha podido comprobar de verdad qué plantillas existen.
  assert.match(guard, /if \(vivas\) \{/, "estaría abriendo la puerta ante un fallo de red");
});

test("y la pantalla no deja un botón que da vueltas", () => {
  assert.match(pagina, /assignmentsRaw\.length > 0 \?/, "no distingue «al día» de «no carga»");
  assert.match(pagina, /vuelve a intentarlo en unos minutos/i);
  // El botón que llevaba al bucle solo puede salir cuando NO hay pendientes.
  const i = pagina.indexOf("items.length === 0 &&");
  const bloque = pagina.slice(i, i + 1400);
  const botón = bloque.indexOf("Ir al área privada");
  const rama = bloque.indexOf("assignmentsRaw.length > 0 ?");
  assert.ok(rama > 0 && botón > rama, "el botón sigue saliendo sin mirar si hay pendientes");
});
