/**
 * Que la IA pueda cuadrar una pauta de alimentación depende de una cosa: que
 * el dato esté. Estos tests vigilan los dos sitios de los que sale.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GRUPOS, PROFILE_FIELDS, REQUIRED_QUESTIONNAIRE, sanitizeQuestionnaire } from "../lib/profile";
import { ANEXO_SALUD_FIELDS } from "../lib/contract";
import { leerAnexo } from "../lib/anexo-salud";

const raizRepo = join(import.meta.dirname ?? ".", "..");

test("el cuestionario pregunta lo que una pauta necesita", () => {
  /*
   * No es una lista de buenos deseos: cada una de estas cambia los números o
   * el contenido del plan. Sin horario real no se reparte el día; sin saber
   * qué le gusta, el plan se escribe con lo que «debería» comer y no se
   * cumple; sin suplementos se duplican dosis.
   */
  const imprescindibles = [
    "fecha_nacimiento", "altura", "objetivo", "nivel_actividad",
    "comidas_dia", "horario_comidas", "tipo_dieta", "alimentos_base",
    "alimentos_evitar", "alergias", "suplementos", "cocina_tiempo",
    "comidas_fuera", "trabajo", "sueno_horas", "alcohol", "notas",
  ];
  const hay = new Set(PROFILE_FIELDS.map((f) => f.id));
  for (const id of imprescindibles) {
    assert.ok(hay.has(id), `el cuestionario ya no pregunta «${id}»`);
  }
});

test("lo que se añadió no bloquea a nadie", () => {
  /*
   * Veintisiete preguntas obligatorias serían veintisiete motivos para
   * abandonar el formulario. Solo siguen siendo obligatorias las tres de
   * siempre; el resto se puede dejar en blanco y enviar igual.
   */
  assert.deepEqual(REQUIRED_QUESTIONNAIRE, ["fecha_nacimiento", "altura", "objetivo"]);
});

test("todo campo cae en un apartado que existe", () => {
  for (const f of PROFILE_FIELDS) {
    if (f.grupo === undefined) continue;
    assert.ok(GRUPOS.includes(f.grupo), `${f.id} está en un apartado que no existe: ${f.grupo}`);
  }
  // Y ningún apartado se queda vacío, que dejaría un título suelto.
  for (const g of GRUPOS) {
    assert.ok(
      PROFILE_FIELDS.some((f) => (f.grupo ?? GRUPOS[0]) === g),
      `el apartado «${g}» no tiene ni un campo`,
    );
  }
});

test("los campos nuevos se guardan de verdad", () => {
  // `sanitizeQuestionnaire` recorre PROFILE_FIELDS: si un campo se añade al
  // formulario pero no llega aquí, la clienta lo rellena y se pierde al grabar.
  const enviado = Object.fromEntries(PROFILE_FIELDS.map((f) => [f.id, "x"]));
  const guardado = sanitizeQuestionnaire(enviado);
  for (const f of PROFILE_FIELDS) {
    assert.equal(guardado[f.id], "x", `«${f.id}» se pierde al guardar`);
  }
});

test("el anexo se LEE, no se copia al cuestionario", () => {
  /*
   * El anexo es un documento firmado. Si sus respuestas se duplicaran como
   * campos editables del cuestionario, al primer cambio la ficha diría una
   * cosa y el PDF firmado otra — y el que vale es el PDF.
   */
  const delCuestionario = new Set(PROFILE_FIELDS.map((f) => f.id));
  for (const f of ANEXO_SALUD_FIELDS) {
    if (f.key === "fecha_nacimiento") continue; // la pide también, y es la misma
    assert.ok(
      !delCuestionario.has(f.key),
      `«${f.key}» está en el anexo firmado Y en el cuestionario editable: van a divergir`,
    );
  }
});

test("del anexo se enseña el cribado y no las declaraciones", () => {
  const anexo = leerAnexo(
    {
      nombre_completo: "María José",
      fecha_nacimiento: "1990-03-14",
      emergencia_nombre: "Ana",
      emergencia_telefono: "600000000",
      cribado_cardio: "no",
      cribado_tca: "si",
      cribado_medicacion: "si",
      cribado_alergias: "no",
      detalle_afirmativas: "Antecedente de TCA hace 6 años. Tomo levotiroxina.",
      decl_veracidad: true,
      consent_salud: true,
    },
    "2026-11-02T10:00:00Z",
  );
  assert.ok(anexo, "no ha leído nada del anexo");

  const claves = anexo.respuestas.map((r) => r.key);
  // Las declaraciones son obligatorias para firmar: siempre marcadas, no dicen nada.
  assert.ok(!claves.includes("decl_veracidad"), "lista una declaración");
  assert.ok(!claves.includes("consent_salud"), "lista el consentimiento");
  // El nombre y la fecha ya están en la cabecera de la ficha.
  assert.ok(!claves.includes("nombre_completo"), "repite el nombre");
  // Y sí lo que importa.
  assert.ok(claves.includes("cribado_tca"), "no enseña el cribado de TCA");
  assert.ok(claves.includes("emergencia_telefono"), "no enseña el contacto de emergencia");

  assert.equal(anexo.avisos, 2, "no cuenta bien los «sí» del cribado");
  assert.match(anexo.detalle ?? "", /levotiroxina/);
  const tca = anexo.respuestas.find((r) => r.key === "cribado_tca");
  assert.equal(tca?.aviso, true, "un «sí» del cribado tiene que destacarse");
  assert.equal(tca?.valor, "Sí");
  const cardio = anexo.respuestas.find((r) => r.key === "cribado_cardio");
  assert.equal(cardio?.aviso, false);
});

test("un anexo sin respuestas no pinta una tarjeta vacía", () => {
  assert.equal(leerAnexo(null, "2026-11-02T10:00:00Z"), null);
  assert.equal(leerAnexo({}, "2026-11-02T10:00:00Z"), null);
  // Solo declaraciones: nada que enseñar.
  assert.equal(leerAnexo({ decl_veracidad: true, consent_salud: true }, "2026-11-02T10:00:00Z"), null);
});

test("la ficha de la clienta no edita el anexo", () => {
  // Un <input>/<select> dentro del bloque del anexo significaría que alguien
  // puede cambiar desde la ficha lo que dice un documento firmado.
  const ficha = readFileSync(join(raizRepo, "app/miembros/clientas/[email]/page.tsx"), "utf8");
  const i = ficha.indexOf("Salud declarada en el anexo");
  assert.ok(i > 0, "no encuentro el bloque del anexo en la ficha");
  const bloque = ficha.slice(i, ficha.indexOf("{/* Cuestionario */}", i));
  assert.doesNotMatch(bloque, /<(input|select|textarea)\b/, "el anexo se está editando desde la ficha");
});
