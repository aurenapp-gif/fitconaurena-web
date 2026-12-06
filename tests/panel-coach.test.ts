/**
 * El panel de la coach: la barra oscura flotante y sus grupos.
 *
 * Lo que se vigila no es cómo queda, sino que agrupar NO haya escondido nada:
 * las diez secciones de antes siguen estando y siguen a un solo clic. Meterlas
 * detrás de cuatro carpetas habría quedado muy limpio y le habría costado un
 * clic de más a cada cosa que hace al día.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const raiz = join(import.meta.dirname ?? ".", "..");
const leer = (p: string) => readFileSync(join(raiz, p), "utf8");
const shell = leer("components/AppShell.tsx");
const grupos = shell.slice(shell.indexOf("const GRUPOS_COACH"), shell.indexOf("/** Las mismas entradas"));

test("agrupar no ha perdido ninguna sección por el camino", () => {
  // Las diez que había antes del cambio, uno por uno. Si alguna desaparece,
  // desaparece del panel entero: no hay otra forma de llegar.
  for (const r of [
    "/miembros/tareas", "/miembros/clientas", "/miembros/admin", "/miembros/agenda",
    "/miembros/contratos", "/miembros/ejercicios", "/miembros/analizador",
    "/miembros/contabilidad", "/miembros/equipo", "/miembros/leads",
  ]) {
    assert.ok(grupos.includes(`href: "${r}"`), `se ha perdido ${r} al agrupar`);
  }
});

test("ninguna sección queda a un clic de más", () => {
  /*
   * Esta es la propiedad que distingue «agrupado» de «escondido». Cada entrada
   * de la barra lleva a su pantalla: no hay páginas-carpeta intermedias que
   * solo sirvan para volver a elegir.
   */
  const destinos = Array.from(grupos.matchAll(/href: "([^"]+)"/g)).map((m) => m[1]);
  assert.ok(destinos.length >= 13, `pocas entradas: ${destinos.length}`);
  for (const d of destinos) {
    assert.ok(d.startsWith("/miembros/"), `${d} no es una pantalla`);
  }
  // Y no se repite ninguna: dos entradas al mismo sitio son dudas, no atajos.
  assert.equal(new Set(destinos).size, destinos.length, "hay destinos repetidos en la barra");
});

test("un grupo que se queda sin entradas no deja el título suelto", () => {
  // «Dinero» es entero del CEO: al equipo no le puede quedar el rótulo solo.
  assert.match(shell, /\.filter\(\(g\) => g\.items\.length > 0\)/);
  assert.match(shell, /g\.items\.filter\(\(x\) => ceo \|\| !x\.soloCeo\)/);
});

test("la hoja del móvil no repite lo que ya está en la barra de abajo", () => {
  // Dos entradas con el mismo rótulo son dos oportunidades de equivocarse, y
  // «Formación» lleva a sitios distintos según quién seas.
  assert.match(shell, /const yaEnLaBarra = new Set\(pestanas\.flatMap\(\(i\) => \[i\.href, i\.label\]\)\)/);
  assert.match(shell, /!yaEnLaBarra\.has\(i\.href\) && !yaEnLaBarra\.has\(i\.label\)/);
});

test("la barra flotante deja el mismo pasillo que espera el contenido", () => {
  /*
   * `main.app-main` reserva 15 rem (240 px) a la izquierda en escritorio. La
   * barra flota: 14 de hueco + 212 de ancho + 14 de hueco = 240. Si una de las
   * tres cifras cambiara sin la otra, el contenido se metería debajo de la
   * barra o quedaría un pasillo vacío.
   */
  assert.match(shell, /left-\[14px\][\s\S]{0,80}w-\[212px\]/);
  assert.match(leer("app/globals.css"), /padding-left: 15rem;/);
});

test("la salida no se va por debajo del borde", () => {
  // Con cinco grupos la lista no siempre cabe en un portátil. Lo que se
  // desplaza es la lista; la marca y «cerrar sesión» se quedan quietas.
  assert.match(shell, /flex min-h-0 flex-1 flex-col gap-0\.5 overflow-y-auto/);
  assert.match(shell, /flex shrink-0 items-center gap-3 rounded-\[12px\] border-t border-page\/15/);
});

test("encima del amarillo, texto en tinta", () => {
  // Blanco sobre #FFC93C da 1,6:1 y las palabras desaparecen. Es la misma
  // regla que vigila tests/estilo.test.ts, comprobada aquí en la pestaña activa.
  const activa = shell.slice(shell.indexOf("const enlaceLateral"), shell.indexOf("const tituloGrupo"));
  assert.match(activa, /bg-accent text-ink/);
  assert.doesNotMatch(activa, /bg-accent[^"]*text-white/);
});

test("«Hoy» se llama igual en la barra y en la pantalla", () => {
  // Un enlace que se llama «Hoy» y lleva a una página titulada «Tareas» hace
  // dudar de si has llegado a donde querías.
  assert.match(grupos, /href: "\/miembros\/tareas", label: "Hoy"/);
  const pagina = leer("app/miembros/tareas/page.tsx");
  assert.match(pagina, /<h1 className="page-title mb-1">Hoy<\/h1>/);
  assert.match(pagina, /title: "Hoy"/);
});
