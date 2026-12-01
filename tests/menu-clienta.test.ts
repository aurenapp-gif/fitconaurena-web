/**
 * Lo que la clienta ve en el menú, decidido con los números de 30 días sobre
 * 34 clientas activas:
 *
 *   abrir el plan  28 clientas · 859 veces
 *   revisión       26 · 40
 *   hábitos        17 · 244
 *   ENTRENAR        7 · 37      ← 18 tienen plan legible y nunca han entrenado
 *   FitAI           2 · 2       ← lo más caro por uso
 *   herramientas    0 · 0
 *   llamada         0 · 0
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const shell = readFileSync(join(import.meta.dirname ?? ".", "..", "components/AppShell.tsx"), "utf8");
const pestanas = shell.slice(shell.indexOf("const PESTANAS"), shell.indexOf("const RESTO"));
const resto = shell.slice(shell.indexOf("const RESTO"), shell.indexOf("const COACH"));

test("entrenar está en la barra, no escondido tras «Más»", () => {
  // Abren el plan 859 veces al mes y entrenan 37. Lo que hacen a diario
  // estaba en la barra; lo que queremos que hagan, a dos toques.
  assert.match(pestanas, /href: "\/miembros\/entreno"/);
  assert.doesNotMatch(resto, /href: "\/miembros\/entreno"/);
});

test("la barra son cuatro, y las cuatro son cosas que hace ella", () => {
  // Con «Más» son cinco: el máximo que cabe sin apretujarse en un móvil.
  const n = (pestanas.match(/href: "/g) ?? []).length;
  assert.equal(n, 4, `la barra tiene ${n} y debería tener 4`);
  for (const r of ["/miembros", "/miembros/perfil", "/miembros/entreno", "/miembros/checkins"]) {
    assert.ok(pestanas.includes(`href: "${r}"`), `falta ${r} en la barra`);
  }
});

test("no se le ofrece lo que no usa nadie", () => {
  // Siguen existiendo: esto no borra pantallas, deja de ofrecerlas.
  for (const r of ["/miembros/fitai", "/miembros/herramientas"]) {
    assert.doesNotMatch(pestanas + resto, new RegExp(`href: "${r}"`), `${r} no debería estar en el menú`);
  }
});

test("los avisos siguen alcanzables, dentro de «Más»", () => {
  // Es lo único que no hace ella sino que recibe, y le llega al móvil como
  // notificación: no necesita ir a buscarlo. Pero tiene que poder.
  assert.match(resto, /href: "\/miembros\/comunicados"/);
});
