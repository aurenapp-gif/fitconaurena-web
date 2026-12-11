/**
 * El aviso de «te quedan preguntas por contestar».
 *
 * De dónde sale: el cuestionario pasó de 16 a 27 preguntas y las 52 que ya lo
 * habían rellenado se quedaron con las 11 nuevas en blanco. Nadie se lo dijo,
 * porque `cuestionarioPendiente` las cuenta como entregadas —a propósito, para
 * no reabrirles el onboarding por un cambio nuestro—. Resultado medido en
 * producción: «alimentos que te gustan», que es la pregunta que más cambia una
 * pauta, la habían contestado 2 de 52.
 *
 * Lo que vigilan estas pruebas es que el contador no mienta en ninguno de los
 * dos sentidos. Si cuenta de menos, el aviso no aparece y seguimos igual. Si
 * cuenta de más —reclamando lo opcional o lo que ya contestó— se convierte en
 * un aviso que no se puede apagar, y eso enseña a ignorarlo.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  PROFILE_FIELDS,
  REQUIRED_QUESTIONNAIRE,
  cuestionarioPendiente,
  respuestasQueFaltan,
  type Questionnaire,
} from "../lib/profile";

/** Lo que de verdad se le puede reclamar: todo menos lo marcado opcional. */
const RECLAMABLES = PROFILE_FIELDS.filter((f) => !f.opcional).length;

test("sin cuestionario, faltan todas las que se pueden reclamar", () => {
  assert.equal(respuestasQueFaltan(null).length, RECLAMABLES);
  assert.equal(respuestasQueFaltan({}).length, RECLAMABLES);
});

test("lo opcional no se reclama nunca", () => {
  /*
   * Son las dos de la báscula. El peso sale de sus revisiones y el objetivo en
   * kilos no hace falta para cuadrar nada: la etiqueta dice «opcional», así que
   * pedirlo contradice lo que le hemos puesto delante.
   */
  const opcionales = PROFILE_FIELDS.filter((f) => f.opcional).map((f) => f.id);
  assert.ok(opcionales.length > 0, "alguna debería estar marcada opcional");
  const faltan = respuestasQueFaltan({}).map((f) => f.id);
  for (const id of opcionales) {
    assert.ok(!faltan.includes(id), `${id} está marcada opcional y se está reclamando`);
  }
});

test("el contador baja a medida que contesta", () => {
  const q: Questionnaire = {};
  const antes = respuestasQueFaltan(q).length;
  q.objetivo = "Perder grasa sin perder fuerza";
  const despues = respuestasQueFaltan(q).length;
  assert.equal(despues, antes - 1);
});

test("una respuesta en blanco no cuenta como contestada", () => {
  // Enviar el formulario guarda cadenas vacías; si contaran, el aviso
  // desaparecería sin que ella haya escrito nada.
  const antes = respuestasQueFaltan({}).length;
  assert.equal(respuestasQueFaltan({ objetivo: "", altura: "   " }).length, antes);
});

test("a quien contestó la edad en el formulario viejo no se le reclama la fecha", () => {
  /*
   * 16 de las 74 dieron los años y nunca la fecha exacta. El expediente los
   * recupera de ahí, así que ya nos lo dijo. Un aviso que reclama algo
   * contestado es un aviso que se aprende a ignorar.
   */
  const faltan = respuestasQueFaltan({ edad: "34" }).map((f) => f.id);
  assert.ok(!faltan.includes("fecha_nacimiento"));
  // Pero a quien no dio ninguna de las dos, sí.
  assert.ok(respuestasQueFaltan({}).map((f) => f.id).includes("fecha_nacimiento"));
});

test("las 11 nuevas son justo las que se le van a reclamar a las de antes", () => {
  /*
   * Un cuestionario de los viejos: las 16 preguntas que existían entonces,
   * rellenas. Lo que quede por contestar tiene que ser exactamente lo que se
   * añadió después, ni una más.
   */
  const viejo: Questionnaire = {
    altura: "165", objetivo: "Perder grasa", fecha_nacimiento: "1990-03-14",
    peso_actual: "68", peso_objetivo: "62", nivel_actividad: "Trabajo sentada",
    pasos_dia: "7000", dias_entreno: "3, lunes y miércoles a las 7",
    lugar_entreno: "Gimnasio", experiencia: "Dos años", comidas_dia: "4",
    alimentos_evitar: "No me gusta el pescado azul", alergias: "Ninguna",
    ciclo: "Regular", lesiones: "Ninguna", notas: "Nada más",
  };
  const faltan = respuestasQueFaltan(viejo).map((f) => f.id).sort();
  /*
   * Esta lista no es una suposición: son las once que en producción, en
   * diciembre de 2026, tenían entre 1 y 3 respuestas de 52, mientras las otras
   * dieciséis tenían entre 31 y 51.
   */
  assert.deepEqual(faltan, [
    "agua_dia", "alcohol", "alimentos_base", "cocina_tiempo", "comidas_fuera",
    "dietas_antes", "horario_comidas", "sueno_horas", "suplementos",
    "tipo_dieta", "trabajo",
  ]);
});

test("los dos avisos de la portada no pueden salir juntos", () => {
  /*
   * A quien no ha entregado el cuestionario se le pide el cuestionario, no un
   * recuento de casillas. Que salgan los dos a la vez es contradictorio: uno
   * dice «te falta rellenarlo» y el otro «te faltan 11 de 27».
   *
   * En la portada el recuento solo se calcula si el otro aviso no sale; esto
   * comprueba la condición que lo garantiza.
   */
  const aMedias = { questionnaire: { altura: "165" } as Questionnaire, questionnaire_completed_at: null };
  assert.equal(cuestionarioPendiente(aMedias), true, "con solo la altura, el cuestionario está pendiente");

  const entregado = {
    questionnaire: Object.fromEntries(REQUIRED_QUESTIONNAIRE.map((k) => [k, k === "fecha_nacimiento" ? "1990-03-14" : "x"])) as Questionnaire,
    questionnaire_completed_at: null,
  };
  assert.equal(cuestionarioPendiente(entregado), false, "con las tres obligatorias, ya no está pendiente");
  assert.ok(respuestasQueFaltan(entregado.questionnaire).length > 0, "y ahí es donde entra el recuento");
});
