/**
 * El fichero que se lleva la coach para hacer las pautas.
 *
 * Dos cosas que vigilar: que lleve lo que hace falta y que NO lleve lo que no
 * hace falta. Lo segundo importa más, porque un fichero con datos de salud
 * sale de la plataforma y ya no vuelve.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expedienteDe, expedienteEnTexto, type EntradaExport } from "../lib/exportar-clienta";

const raizRepo = join(import.meta.dirname ?? ".", "..");

const maria: EntradaExport = {
  email: "mjose@ejemplo.com",
  display_name: "María José",
  created_at: "2026-09-01T10:00:00Z",
  questionnaire: {
    fecha_nacimiento: "1990-03-14",
    altura: "165",
    objetivo: "Perder grasa",
    horario_comidas: "desayuno 10:00, comida 15:30, cena 22:00",
    alimentos_base: "pollo, arroz, huevos, yogur",
    // alergias y suplementos, a propósito sin contestar
  },
  anexo: {
    signed_at: "2026-09-02T09:00:00Z",
    field_values: {
      nombre_completo: "María José Ruiz",
      cribado_tca: "si",
      cribado_cardio: "no",
      detalle_afirmativas: "Antecedente de TCA hace 6 años.",
      consent_salud: true,
    },
  },
  checkins: [
    { created_at: "2026-09-10T08:00:00Z", weight: 68.4, waist: 82, hips: 101, cumplimiento: 90, pasos_media: 7000, agua_media: 15, dias_entreno: 3, comidas_fuera: 2 },
    { created_at: "2026-10-10T08:00:00Z", weight: 66.9, waist: 79, hips: 100, cumplimiento: 70, pasos_media: 8000, agua_media: 20, dias_entreno: 4, comidas_fuera: 1 },
    { created_at: "2026-11-10T08:00:00Z", weight: null, waist: null, hips: null, cumplimiento: null, pasos_media: null, agua_media: null, dias_entreno: null, comidas_fuera: null },
  ],
  // De la más reciente a la más antigua, como las devuelve la consulta.
  planes: [
    { title: "Nutrición semana 5-8", kcal: 1750, protein_g: 120, created_at: "2026-10-12T10:00:00Z" },
    { title: "Nutrición semana 1-4", kcal: 1800, protein_g: 100, created_at: "2026-09-03T10:00:00Z" },
  ],
};

test("el expediente lleva la pregunta, no solo la clave", () => {
  const x = expedienteDe(maria);
  const alimentacion = x.cuestionario["Tu alimentación"];
  assert.ok(alimentacion, "falta el apartado de alimentación");
  const horario = alimentacion.find((r) => r.pregunta.includes("horas comes"));
  assert.equal(horario?.respuesta, "desayuno 10:00, comida 15:30, cena 22:00");
});

test("lo que no se sabe se dice, no se omite", () => {
  /*
   * Si un campo vacío desapareciera del fichero, quien lo lea no distingue
   * «no tiene alergias» de «no se lo hemos preguntado». Rellenar ese hueco a
   * ojo es justo el fallo que esto viene a evitar.
   */
  const x = expedienteDe(maria);
  const alergias = x.cuestionario["Tu alimentación"].find((r) => r.pregunta.includes("Alergias"));
  assert.equal(alergias?.respuesta, null, "un campo sin contestar no puede salir como contestado");
  assert.ok(x.huecos.some((h) => h.includes("Alergias")), "no avisa de que faltan las alergias");

  const texto = expedienteEnTexto(x);
  assert.match(texto, /sin contestar/);
  assert.match(texto, /Lo que NO sabemos de ella/);
});

test("el cribado de salud viaja con el expediente", () => {
  const x = expedienteDe(maria);
  assert.ok(x.salud, "no lleva el anexo");
  assert.equal(x.salud.avisos, 1);
  assert.match(x.salud.detalle ?? "", /TCA/);
  assert.equal(x.salud.firmadoEl, "2026-09-02");
});

test("sin anexo firmado se dice claramente, no se calla", () => {
  const x = expedienteDe({ ...maria, anexo: null });
  assert.equal(x.salud, null);
  assert.ok(x.huecos.includes("Anexo de salud sin firmar"));
  assert.match(expedienteEnTexto(x), /No ha firmado el anexo/);
});

test("el peso sin número no se cuela como dato", () => {
  const x = expedienteDe(maria);
  // La revisión en la que no apuntó nada sigue saliendo (que no apunte es un
  // dato), pero su peso es null y no cuenta como peso.
  assert.equal(x.seguimiento.length, 3);
  assert.equal(x.seguimiento[2].peso_kg, null, "una revisión sin peso no es un peso");
  assert.equal(x.basicos.peso_partida_kg, 68.4);
  assert.equal(x.basicos.peso_actual_kg, 66.9, "el peso de hoy es el último que SÍ apuntó");
});

test("NO se lleva el DNI, el domicilio ni la firma (el nombre sí)", () => {
  /*
   * Para cuadrar unas comidas no hacen falta, y un fichero que se mueve entre
   * herramientas debe llevar lo justo. Se comprueba sobre el JSON entero
   * porque el riesgo no es que se pongan a propósito, sino que entren de
   * rebote al añadir un campo nuevo al anexo o al perfil.
   */
  const x = expedienteDe({
    ...maria,
    anexo: {
      signed_at: "2026-09-02T09:00:00Z",
      field_values: {
        ...(maria.anexo?.field_values ?? {}),
        dni: "12345678Z",
        domicilio: "Calle Falsa 123",
        codigo_postal: "28001",
      },
    },
  });
  const crudo = JSON.stringify(x);
  for (const prohibido of ["12345678Z", "Calle Falsa", "28001", "signature", "firma_png"]) {
    assert.ok(!crudo.includes(prohibido), `el expediente se lleva «${prohibido}»`);
  }
  assert.equal(x.clienta.nombre, "María José", "falta el nombre de pila");
  // El nombre y apellidos SÍ van, a diferencia del DNI: con setenta y cuatro
  // expedientes hace falta saber de quién es cada uno.
  assert.equal(x.clienta.nombre_completo, "María José Ruiz", "falta el nombre y apellidos");
});

test("la ruta de exportación comprueba quién la llama", () => {
  const ruta = readFileSync(
    join(raizRepo, "app/api/miembros/clientas/exportar/route.ts"),
    "utf8",
  );
  assert.match(ruta, /verifySession/, "la ruta no mira la sesión");
  assert.match(ruta, /puedeGestionarClientas/, "la ruta no comprueba que sea del equipo");
  assert.match(ruta, /status: 403/, "la ruta no rechaza a quien no debe");
  // Y queda apuntado quién se llevó datos de salud.
  assert.match(ruta, /expedientes_exportados/, "la exportación no queda registrada");
  // Sin clave de API: se entra con la sesión del navegador y nada más.
  assert.doesNotMatch(ruta, /process\.env\.[A-Z_]*API_KEY/, "la ruta acepta una clave de API");
});

test("el de TODAS se baja desde arriba, no al final de la lista", () => {
  /*
   * Estaba debajo de la lista de clientas. Con setenta y tantas filas eso son
   * dos pantallas de scroll: la opción existía pero no estaba disponible, que
   * no es lo mismo. Va donde se buscan las acciones de la página.
   */
  const lista = readFileSync(join(raizRepo, "app/miembros/clientas/page.tsx"), "utf8");
  const exportar = lista.indexOf("<ExportarExpedientes />");
  const filas = lista.indexOf("<ClientasLista");
  assert.ok(exportar > 0, "no se puede bajar el expediente de todas desde la lista");
  assert.ok(filas > 0, "no está la lista de clientas");
  assert.ok(exportar < filas, "el botón de bajar los expedientes está debajo de la lista");
});

test("hay dos puertas: el de todas y el de una", () => {
  // Sin email, la ruta devuelve todas; con email, solo esa. Las dos pantallas
  // usan el mismo componente y la misma ruta.
  const lista = readFileSync(join(raizRepo, "app/miembros/clientas/page.tsx"), "utf8");
  const ficha = readFileSync(join(raizRepo, "app/miembros/clientas/[email]/page.tsx"), "utf8");
  assert.match(lista, /<ExportarExpedientes \/>/, "falta el de todas");
  assert.match(ficha, /<ExportarExpedientes email=\{member\} \/>/, "falta el de una clienta");
  const ruta = readFileSync(join(raizRepo, "app/api/miembros/clientas/exportar/route.ts"), "utf8");
  assert.match(ruta, /sin `email`, todas/, "la ruta ya no documenta el caso de todas");
});

/*
 * ─── Que el expediente lleve TODO lo que hace falta para pautar ───────────
 *
 * La lista la puso él, campo a campo. Estos tests son esa lista: si alguien
 * estrecha una consulta o quita un campo, el fichero se queda corto sin que
 * se note hasta que alguien intente hacer una pauta con él.
 */

test("los datos básicos salen juntos y con su unidad", () => {
  const x = expedienteDe(maria);
  assert.equal(x.clienta.nombre_completo, "María José Ruiz");
  assert.equal(x.clienta.email, "mjose@ejemplo.com");
  assert.equal(x.clienta.sexo, "mujer", "la ecuación del metabolismo basal depende del sexo");
  assert.equal(x.clienta.fecha_nacimiento, "1990-03-14", "la fecha, no solo la edad");
  assert.equal(x.basicos.altura_cm, 165);
  assert.equal(x.basicos.peso_objetivo_kg, null, "no la contestó: no se inventa");
  assert.equal(x.basicos.objetivo, "Perder grasa");
});

test("el peso de partida dice de dónde sale", () => {
  /*
   * Hay dos sitios donde puede estar y no dan lo mismo: el de la primera
   * revisión está pesado y el del cuestionario lo escribió ella de memoria el
   * día que se apuntó. Quien calcule un déficit tiene derecho a saber cuál es.
   */
  const x = expedienteDe(maria);
  assert.equal(x.basicos.peso_partida_kg, 68.4);
  assert.equal(x.basicos.peso_partida_origen, "primera revisión");

  const sinRevisiones = expedienteDe({ ...maria, checkins: [], questionnaire: { ...maria.questionnaire, peso_actual: "70" } });
  assert.equal(sinRevisiones.basicos.peso_partida_kg, 70);
  assert.equal(sinRevisiones.basicos.peso_partida_origen, "cuestionario");

  const sinNada = expedienteDe({ ...maria, checkins: [], questionnaire: {} });
  assert.equal(sinNada.basicos.peso_partida_kg, null);
  assert.ok(sinNada.huecos.some((h) => h.includes("Peso de partida")));
});

test("la primera pauta y la de ahora, las dos", () => {
  // Con una sola no se sabe si lo que lleva puesto es un ajuste o el punto de
  // partida, y de ahí depende si tocar las calorías o esperar.
  const x = expedienteDe(maria);
  assert.ok(x.plan);
  assert.equal(x.plan.inicial?.kcal, 1800, "la inicial es la más antigua");
  assert.equal(x.plan.inicial?.fecha, "2026-09-03");
  assert.equal(x.plan.actual?.kcal, 1750, "la de ahora es la más reciente");
  assert.equal(x.plan.actual?.fecha, "2026-10-12");
});

test("la proteína sale por kilo, no solo en gramos", () => {
  /*
   * «120 g» no dice nada sin el peso detrás: para 60 kg son 2 g/kg y para 90
   * son 1,3. Lo que se mira es g/kg y si cae entre 1,4 y 1,8.
   */
  const x = expedienteDe(maria);
  assert.equal(x.plan?.peso_usado_kg, 66.9, "se calcula con el peso de hoy, no con el de partida");
  assert.equal(x.plan?.proteina_g_por_kg, 1.8, "120 g para 66,9 kg");
  assert.equal(x.plan?.proteina_en_rango, true);

  const corta = expedienteDe({ ...maria, planes: [{ title: "Baja", kcal: 1700, protein_g: 70, created_at: "2026-10-12T10:00:00Z" }] });
  assert.equal(corta.plan?.proteina_g_por_kg, 1);
  assert.equal(corta.plan?.proteina_en_rango, false);
  assert.ok(corta.huecos.some((h) => h.includes("Proteína fuera de")), "no avisa de la proteína baja");
});

test("entre 1,4 y 1,6 el expediente no contradice al analizador", () => {
  /*
   * El analizador marca como problema de prioridad alta toda pauta por debajo
   * de 1,6 g/kg EN DÉFICIT. El rango de la exportación empieza en 1,4. Una
   * clienta que busca perder grasa con 1,5 leería «dentro de rango» aquí y
   * «se queda corta de proteína» en su ficha. Sale avisado en los huecos.
   */
  const q = { ...maria.questionnaire, objetivo: "Quiero perder grasa de la barriga" };
  const x = expedienteDe({
    ...maria,
    questionnaire: q,
    planes: [{ title: "Ajuste", kcal: 1700, protein_g: 100, created_at: "2026-10-12T10:00:00Z" }],
  });
  assert.equal(x.plan?.proteina_g_por_kg, 1.5);
  assert.equal(x.plan?.proteina_en_rango, true, "1,5 está dentro de 1,4-1,8");
  assert.ok(
    x.huecos.some((h) => h.includes("analizador pide")),
    "el fichero daría por buena una pauta que la ficha marca como problema",
  );

  // Quien no busca perder grasa no recibe ese aviso: el suelo de 1,6 es del déficit.
  const mantiene = expedienteDe({
    ...maria,
    questionnaire: { ...maria.questionnaire, objetivo: "Ganar músculo" },
    planes: [{ title: "Ajuste", kcal: 1700, protein_g: 100, created_at: "2026-10-12T10:00:00Z" }],
  });
  assert.ok(!mantiene.huecos.some((h) => h.includes("analizador pide")));
});

test("el seguimiento lleva cintura, cadera y cumplimiento", () => {
  /*
   * Para «Tonificar» y «Salud y hábitos» la báscula sola engaña: quien
   * recompone pesa lo mismo y pierde cuatro centímetros de cintura. Y sin
   * saber si cumplió el plan, bajarle las calorías porque no baja de peso es
   * resolver el problema equivocado.
   */
  const x = expedienteDe(maria);
  assert.equal(x.seguimiento.length, 3);
  assert.deepEqual(x.seguimiento[0], {
    fecha: "2026-09-10",
    peso_kg: 68.4,
    cintura_cm: 82,
    cadera_cm: 101,
    cumplimiento_pct: 90,
    pasos_dia: 7000,
    agua_l: 1.5,
    dias_entrenados_semana: 3,
    comidas_fuera_semana: 2,
  });
  assert.equal(x.seguimiento[1].cintura_cm, 79, "la cintura bajó tres centímetros");
});

test("el agua sale en litros, no en décimas", () => {
  // En la base se guarda 15 para no pelearse con la coma en el móvil. Quien
  // lea el fichero no tiene por qué saberlo: 15 L de agua al día no existen.
  const x = expedienteDe(maria);
  assert.equal(x.seguimiento[0].agua_l, 1.5);
  assert.equal(x.seguimiento[1].agua_l, 2);
});

test("si nunca se midió la cintura o el cumplimiento, se dice", () => {
  const x = expedienteDe({
    ...maria,
    checkins: [{ created_at: "2026-09-10T08:00:00Z", weight: 68.4 }],
  });
  assert.ok(x.huecos.some((h) => h.includes("Cintura y cadera")), "no avisa de que no hay medidas");
  assert.ok(x.huecos.some((h) => h.includes("Cumplimiento")), "no avisa de que no hay cumplimiento");

  const sinRevisiones = expedienteDe({ ...maria, checkins: [] });
  assert.ok(sinRevisiones.huecos.includes("Ninguna revisión registrada"));
});

test("la consulta de revisiones no deja columnas fuera", () => {
  /*
   * Todo lo de arriba da igual si la consulta solo pide el peso: el módulo
   * recibiría los campos vacíos y el fichero saldría cojo sin un solo error.
   * Aquí se mira el `select` de verdad.
   */
  const ruta = readFileSync(join(raizRepo, "app/api/miembros/clientas/exportar/route.ts"), "utf8");
  const i = ruta.indexOf('sbSelect<CheckIn>');
  assert.ok(i > 0, "ya no se leen las revisiones");
  const consulta = ruta.slice(i, i + 400);
  for (const col of ["weight", "waist", "hips", "cumplimiento", "pasos_media", "agua_media", "dias_entreno", "comidas_fuera"]) {
    assert.ok(consulta.includes(col), `la exportación no pide «${col}» de las revisiones`);
  }
  // Y todas las pautas, no solo la última: la primera es la de partida.
  assert.match(ruta, /planes: planesPor\.get\(k\)/, "la exportación solo se lleva una pauta");
});

test("el texto corrido lleva lo mismo que el JSON", () => {
  const t = expedienteEnTexto(expedienteDe(maria));
  assert.match(t, /María José Ruiz/);
  assert.match(t, /mujer/);
  assert.match(t, /nacida el 1990-03-14/);
  assert.match(t, /Peso de partida → 68,4 kg \(primera revisión\)/);
  assert.match(t, /Primera pauta →.*1800 kcal/);
  assert.match(t, /Pauta de ahora →.*1750 kcal/);
  assert.match(t, /1,8 g por kilo/);
  assert.match(t, /cintura 82 cm/);
  assert.match(t, /cumplió el plan al 90 %/);
  assert.match(t, /1,5 L de agua/);
});

test("el cuestionario pregunta a qué HORA entrena", () => {
  // No se come igual antes de entrenar a las 7 que a las 21.
  const x = expedienteDe(maria);
  const entreno = x.cuestionario["Entrenamiento"];
  assert.ok(entreno.some((r) => /hora/i.test(r.pregunta)), "no se pregunta la hora de entreno");
});

test("no se lleva el contacto de emergencia ni repite el detalle", () => {
  /*
   * El contacto de emergencia son el nombre y el TELÉFONO de otra persona,
   * que no ha firmado nada y a la que no se le va a pautar nada. Sigue en la
   * ficha de la clienta, que es donde hace falta si pasa algo; en un fichero
   * que se mueve entre herramientas, no.
   *
   * Y el detalle de las afirmativas viaja en `detalle`: si además saliera en
   * la lista de respuestas, se imprimía dos veces seguidas.
   */
  const x = expedienteDe({
    ...maria,
    anexo: {
      signed_at: "2026-09-02T09:00:00Z",
      field_values: {
        ...(maria.anexo?.field_values ?? {}),
        emergencia_nombre: "Ana Pérez",
        emergencia_telefono: "600123456",
      },
    },
  });
  const crudo = JSON.stringify(x);
  assert.ok(!crudo.includes("600123456"), "se lleva el teléfono de un tercero");
  assert.ok(!crudo.includes("Ana Pérez"), "se lleva el nombre de un tercero");

  const detalles = (x.salud?.respuestas ?? []).filter((r) => /Detalle de las/i.test(r.pregunta));
  assert.equal(detalles.length, 0, "el detalle sale dos veces");
  assert.match(x.salud?.detalle ?? "", /TCA/, "pero el detalle tiene que seguir estando");
  const texto = expedienteEnTexto(x);
  assert.equal((texto.match(/Antecedente de TCA/g) ?? []).length, 1, "el detalle se imprime dos veces");
});
