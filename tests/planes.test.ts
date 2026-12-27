/**
 * Qué se guardó de cada plan, y que NINGUNO se lea ya con IA.
 *
 * Los planes se leían mandando el archivo a un modelo. Cada plan nuevo era una
 * lectura pagada, y los planes no paran: 119 subidos en treinta días. La coach
 * pidió quitarlo, y la última prueba de este archivo es la que impide que
 * vuelva.
 *
 * Lo que se leyó en su día sigue guardado y sigue saliendo en las pantallas de
 * las clientas: eso es lo que comprueban las demás.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { lecturaGuardada, type PlanLeible } from "../lib/planes";

const raiz = join(import.meta.dirname ?? ".", "..");

const plan = (extra: Partial<PlanLeible> = {}): PlanLeible => ({
  id: "p1", type: "nutricion", file_path: "nutricion-plan.pdf", ...extra,
});

test("un plan sin leer no tiene nada que enseñar", () => {
  // `null` es «no hay lectura»: quien la pide enseña el archivo del plan.
  assert.equal(lecturaGuardada(plan()), null);
});

test("un plan que se leyó en su día se sigue usando", () => {
  const leido = lecturaGuardada(plan({
    contenido: "Desayuno: copos de avena 67 g",
    contenido_at: "2026-09-18T10:00:00Z",
  }));
  assert.ok(leido, "tiene lectura guardada");
  assert.match(leido.texto ?? "", /67 g/, "y se devuelve tal cual estaba");
});

test("un plan que no se dejó leer da lectura vacía, no null", () => {
  const leido = lecturaGuardada(plan({ contenido: null, contenido_at: "2026-09-18T10:00:00Z" }));
  assert.deepEqual(
    leido, { estructura: null, texto: null },
    "hay fecha de lectura y no hay lectura: ese archivo no se deja entender"
  );
});

test("sin fecha de lectura no hay lectura, aunque no haya contenido", () => {
  assert.equal(
    lecturaGuardada(plan({ contenido: null, contenido_at: null })), null,
    "sin fecha no se llegó a leer nunca"
  );
});

test("NADA de la app llama ya a un modelo", () => {
  /*
   * ESTA ES LA PRUEBA QUE CUIDA EL DINERO.
   *
   * Leer un plan con IA era el último gasto de modelo que quedaba en la app
   * (FitAI y las herramientas se borraron antes). La coach lo quitó porque no
   * paraba de crecer: 18 lecturas en septiembre, 36 en octubre, 59 en
   * noviembre, 63 en diciembre.
   *
   * Si alguien vuelve a meter una llamada a un modelo, aquí se entera.
   */
  const dirs = ["lib", "app", "components"];
  const sospechosas = [/@anthropic-ai\/sdk/, /messages\.stream\(/, /messages\.create\(/, /ANTHROPIC_API_KEY/];
  const encontrados: string[] = [];
  const recorre = (dir: string) => {
    for (const e of readdirSync(join(raiz, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) { recorre(rel); continue; }
      if (!/\.(ts|tsx)$/.test(e.name)) continue;
      const texto = readFileSync(join(raiz, rel), "utf8");
      for (const patron of sospechosas) {
        if (patron.test(texto)) encontrados.push(`${rel} (${patron.source})`);
      }
    }
  };
  dirs.forEach(recorre);
  assert.deepEqual(encontrados, [], "ha vuelto una llamada a un modelo: eso se paga por cada uso");
});

test("y el paquete del modelo ya no está instalado", () => {
  // Mientras siga en package.json, volver a llamarlo es un import de una línea.
  const pkg = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8"));
  assert.ok(!pkg.dependencies?.["@anthropic-ai/sdk"], "sigue instalado el SDK del modelo");
  assert.ok(!pkg.devDependencies?.["@anthropic-ai/sdk"], "sigue instalado el SDK del modelo");
});
