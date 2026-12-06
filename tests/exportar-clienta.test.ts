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
    { created_at: "2026-09-10T08:00:00Z", weight: 68.4 },
    { created_at: "2026-10-10T08:00:00Z", weight: 66.9 },
    { created_at: "2026-11-10T08:00:00Z", weight: null },
  ],
  plan: { title: "Nutrición semana 1-4", kcal: 1800, protein_g: 120 },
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
  assert.equal(x.evolucion.length, 2, "una revisión sin peso no es un peso");
  assert.deepEqual(x.evolucion[0], { fecha: "2026-09-10", peso: 68.4 });
});

test("NO se lleva el DNI, el domicilio ni la firma", () => {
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
  assert.ok(!crudo.includes("María José Ruiz"), "se lleva el nombre completo del documento");
  assert.equal(x.clienta.nombre, "María José", "debería ir solo el nombre de pila");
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
