/**
 * EL CONTRATO, BLINDADO: ni huecos ni datos que no se sostienen.
 *
 * DE DÓNDE SALE ESTE FICHERO. Se revisaron los 42 contratos firmados en
 * producción y salió esto:
 *
 *  - Los 42 sin forma de pago marcada. El PDF tiene las tres casillas (pago
 *    único, financiación, cuotas) y la app no rellenaba ninguna. Es la parte
 *    que hay que enseñar cuando alguien deja de pagar.
 *  - Los 42 sin constancia de si contrataba como consumidora o como
 *    profesional, de lo que depende que tenga o no los catorce días.
 *  - Los 42 sin derechos de imagen marcados, con fotos y testimonios usándose
 *    igualmente.
 *  - Uno con la letra del DNI equivocada: ese documento no existe.
 *  - Otro con un documento que no es ni DNI ni NIE.
 *  - Tres con un código postal que no son cinco cifras.
 *  - Y el Anexo II-A, que es lo que decide si una clienta conserva el derecho a
 *    que se le devuelva el 100 %, SIN UNA SOLA PRUEBA.
 *
 * Nada de esto se rompió: nunca estuvo puesto. Por eso hay pruebas, y por eso
 * están aquí y no repartidas: el día que alguien toque los campos del contrato,
 * esto es lo que tiene que seguir en verde.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CONDICION_CONSUMIDOR, CONDICION_PROFESIONAL,
  EDAD_MINIMA,
  GRUPOS_CASILLAS,
  IMAGEN_NO, IMAGEN_SI,
  OPCION_DIFERIDO, OPCION_INMEDIATO,
  PAGO_CUOTAS, PAGO_FINANCIACION, PAGO_UNICO,
  FORMAS_PAGO, esFormaPago, fieldsFor, pegasDeFirma, revisaCodigoPostal, revisaDocumento,
  revisaMayoriaDeEdad, revisaRelleno, revisaTelefono, validateFields,
} from "../lib/contract";

const raiz = join(import.meta.dirname ?? ".", "..");
const leer = (f: string) => readFileSync(join(raiz, f), "utf8");

/** Un contrato relleno del todo y bien. Cada prueba estropea UNA cosa. */
const bueno = (extra: Record<string, unknown> = {}) => ({
  nombre_completo: "Ana Pérez Ruiz",
  dni: "12345678Z",
  domicilio: "Calle Mayor 1, 3º B",
  codigo_postal: "28013",
  ciudad: "Madrid",
  pais: "España",
  telefono: "600123456",
  fecha_nacimiento: "1990-05-01",
  condicion_cliente: CONDICION_CONSUMIDOR,
  reconoce_perdida: true,
  derechos_imagen: IMAGEN_NO,
  ...extra,
});

test("un contrato relleno del todo pasa", () => {
  assert.equal(validateFields("contrato", bueno()), null);
});

// ───────────────────────────── la forma de pago ─────────────────────────────
//
// YA NO SE LE PREGUNTA A ELLA. La elige la coach al dar el alta, que es cuando
// se sabe: el programa ya está vendido. Lo que se comprueba aquí es que no
// pueda entrar por la puerta de atrás.

test("la clienta ya no elige cómo paga: no se lo preguntamos", () => {
  const claves = fieldsFor("contrato").map((f) => f.key);
  assert.ok(!claves.includes("forma_pago"), "la forma de pago la pone la coach, no ella");
  assert.ok(!claves.includes("dia_cargo"), "el día de cargo sale del día del alta");
  assert.ok(!claves.includes("inicio_servicio"), "el programa empieza hoy: no hay nada que elegir");
});

test("LO QUE NO VIENE DE ELLA, NO SE ACEPTA DE ELLA", () => {
  // Si llega en el envío, no viene de la pantalla. Un dato de pago de origen
  // desconocido dentro de un contrato firmado es peor que un hueco, porque
  // parece pactado.
  for (const k of ["forma_pago", "dia_cargo", "inicio_servicio"]) {
    assert.match(
      String(validateFields("contrato", bueno({ [k]: "lo que sea" }))),
      /no se rellena aquí/,
      `${k} no debería aceptarse desde el navegador`,
    );
  }
});

test("las tres formas de pago son las del contrato, y solo esas", () => {
  assert.deepEqual(FORMAS_PAGO.map((f) => f.value), [PAGO_UNICO, PAGO_FINANCIACION, PAGO_CUOTAS]);
  assert.ok(esFormaPago(PAGO_CUOTAS));
  assert.ok(!esFormaPago("bizum"));
  assert.ok(!esFormaPago(""));
  assert.ok(!esFormaPago(undefined));
  // Cada una dice qué casilla del Anexo III marca, que es lo que mira la coach.
  FORMAS_PAGO.forEach((f) => assert.match(f.detalle, /Marca «/));
});

test("dar de alta con contrato obliga a decir cómo paga", () => {
  const alta = leer("app/api/miembros/clientas/alta/route.ts");
  assert.match(alta, /esFormaPago\(body\.formaPago\)/);
  assert.match(alta, /templateId && !formaPago/);
  // Y la forma de pago va SOLO en el contrato: el anexo de salud no cobra nada.
  assert.match(alta, /await assign\(templateId, formaPago\)/);

  const asignar = leer("app/api/miembros/contrato/asignar/route.ts");
  assert.match(asignar, /tpl\.kind === "contrato" && !formaPago/);
});

test("al firmar, el pago sale de la asignación y el día, del día del alta", () => {
  const ruta = leer("app/api/miembros/contrato/firmar/route.ts");
  assert.match(ruta, /assignment\.forma_pago/, "la forma de pago la puso la coach");
  assert.match(ruta, /assignment\.assigned_at/, "el día de cargo es el día del alta");
  assert.match(ruta, /formaPago === PAGO_CUOTAS/, "con Sequra las fechas las pone Sequra");
  // Lo que manda el navegador se valida aparte y no pisa nada de esto.
  assert.match(ruta, /const enviados = /);
});

// ─────────────────────── consumidora o profesional ───────────────────────

test("TIENE QUE CONSTAR EN QUÉ CONDICIÓN CONTRATA", () => {
  // De esto depende que se le apliquen los catorce días. No es un trámite.
  const v = bueno();
  delete (v as Record<string, unknown>).condicion_cliente;
  assert.match(String(validateFields("contrato", v)), /Falta elegir/);
});

test("el NIF se pide a la empresa, y solo a la empresa", () => {
  const falta = validateFields("contrato", bueno({ condicion_cliente: CONDICION_PROFESIONAL }));
  assert.match(String(falta), /NIF/);
  assert.equal(
    validateFields("contrato", bueno({ condicion_cliente: CONDICION_PROFESIONAL, nif_empresa: "B12345678" })),
    null
  );
  assert.match(
    String(validateFields("contrato", bueno({ nif_empresa: "B12345678" }))),
    /solo se pide si contratas como profesional/
  );
});

// ───────────────────────── derechos de imagen ─────────────────────────

test("decir que sí o que no a la imagen es obligatorio; decir que no, gratis", () => {
  const v = bueno();
  delete (v as Record<string, unknown>).derechos_imagen;
  assert.match(String(validateFields("contrato", v)), /Falta elegir/);
  // «No autorizo» es una respuesta completa: no pide nada más.
  assert.equal(validateFields("contrato", bueno({ derechos_imagen: IMAGEN_NO })), null);
});

test("si autoriza su imagen, hay que saber para qué y dónde", () => {
  const soloSi = validateFields("contrato", bueno({ derechos_imagen: IMAGEN_SI }));
  assert.match(String(soloSi), /Marca al menos una opción/);
  assert.equal(validateFields("contrato", bueno({
    derechos_imagen: IMAGEN_SI, usos_imagen: ["fotos"], canales_imagen: ["instagram"],
  })), null);
});

test("sin autorización no se guardan usos ni canales", () => {
  // Guardar «Instagram» junto a «no autorizo» es guardar un permiso que no hay.
  assert.match(
    String(validateFields("contrato", bueno({ derechos_imagen: IMAGEN_NO, canales_imagen: ["instagram"] }))),
    /solo se aplican si autorizas/
  );
});

test("no se cuela un canal que no existe", () => {
  assert.match(
    String(validateFields("contrato", bueno({
      derechos_imagen: IMAGEN_SI, usos_imagen: ["fotos"], canales_imagen: ["telepatia"],
    }))),
    /no existe/
  );
});

// ──────────────────────── el documento de identidad ────────────────────────

test("la letra del DNI tiene que cuadrar con el número", () => {
  // En producción hay uno que no cuadra: ese DNI no existe.
  assert.equal(revisaDocumento("12345678Z"), null);
  assert.equal(revisaDocumento("00000001R"), null);
  assert.match(String(revisaDocumento("12345678A")), /debería ser Z/);
});

test("y la del NIE también", () => {
  assert.equal(revisaDocumento("X1234567L"), null);
  assert.equal(revisaDocumento("Y0000001S"), null);
  assert.match(String(revisaDocumento("X1234567M")), /debería ser L/);
});

test("espacios y guiones no son un error de la clienta", () => {
  assert.equal(revisaDocumento(" 12345678-Z "), null);
});

test("el pasaporte de una clienta extranjera se acepta", () => {
  // Hay clientas de fuera: exigir DNI las dejaría sin poder firmar.
  assert.equal(revisaDocumento("AB1234567"), null);
  assert.match(String(revisaDocumento("?!")), /no parece un DNI/);
});

// ──────────────────────────── mayoría de edad ────────────────────────────

test("UNA MENOR NO PUEDE FIRMAR", () => {
  // Un contrato firmado por una menor es anulable: se cae entero con el
  // servicio ya prestado. Nadie lo comprobaba.
  const hoy = new Date("2027-01-01T00:00:00Z");
  assert.equal(revisaMayoriaDeEdad("2009-01-01", hoy), null, "cumple 18 justo hoy");
  assert.match(String(revisaMayoriaDeEdad("2009-01-02", hoy)), new RegExp(`${EDAD_MINIMA} años`));
  assert.match(String(revisaMayoriaDeEdad("2015-06-01", hoy)), new RegExp(`${EDAD_MINIMA} años`));
});

test("y una fecha imposible tampoco pasa", () => {
  assert.match(String(revisaMayoriaDeEdad("1890-01-01")), /Revisa tu fecha/);
  assert.match(String(revisaMayoriaDeEdad("no soy una fecha")), /Revisa tu fecha/);
});

// ─────────────────────── código postal y teléfono ───────────────────────

test("el código postal español son cinco cifras de una provincia que existe", () => {
  assert.equal(revisaCodigoPostal("28013", "España"), null);
  assert.equal(revisaCodigoPostal("01001", "españa"), null);
  assert.match(String(revisaCodigoPostal("2801", "España")), /cinco cifras/);
  assert.match(String(revisaCodigoPostal("99013", "España")), /ninguna provincia/);
});

test("fuera de España no se le exige el formato español", () => {
  assert.equal(revisaCodigoPostal("SW1A 1AA", "Reino Unido"), null);
  assert.match(String(revisaCodigoPostal("", "Reino Unido")), /Falta el código postal/);
});

test("el teléfono tiene que poder marcarse", () => {
  assert.equal(revisaTelefono("600123456"), null);
  assert.equal(revisaTelefono("+34 600 12 34 56"), null);
  assert.match(String(revisaTelefono("60012")), /se queda corto/);
});

// ───────────────── el documento terminado, revisado ─────────────────

/** Atajo: qué dice la revisión con estas casillas marcadas. */
const revisa = (casillas: string[], textos = TODOS_LOS_TEXTOS) =>
  revisaRelleno({
    presentes: new Set([...TODAS_LAS_CASILLAS, ...TODOS_LOS_TEXTOS]),
    textos: new Set(textos),
    casillas: new Set(casillas),
  });

const TODAS_LAS_CASILLAS = GRUPOS_CASILLAS.flatMap((g) => g.casillas);
const TODOS_LOS_TEXTOS = [
  "nombre_completo", "dni", "domicilio", "pais", "email", "telefono", "fecha_nacimiento", "lugar_fecha",
];
const COMPLETO = ["inicio_opcion1", "pago_unico", "condicion_consumidor", "img_no_autorizo"];

test("un contrato entero no tiene nada que reprochar", () => {
  assert.deepEqual(revisa(COMPLETO), []);
});

test("SI LA FORMA DE PAGO SALE EN BLANCO, SE CANTA", () => {
  // Esto es exactamente lo que pasaba en los 42, sin que nadie lo viera.
  const fallos = revisa(COMPLETO.filter((c) => c !== "pago_unico"));
  assert.deepEqual(fallos, ["falta la forma de pago"]);
});

test("dos opciones marcadas en el mismo bloque también es un fallo", () => {
  // Un contrato que dice a la vez «pago único» y «en cuotas» no dice nada.
  const fallos = revisa([...COMPLETO, "pago_cuotas"]);
  assert.deepEqual(fallos, ["hay más de una opción marcada en la forma de pago"]);
});

test("los usos de imagen sí pueden ir varios a la vez", () => {
  assert.deepEqual(revisa([
    "inicio_opcion1", "pago_unico", "condicion_consumidor",
    "img_fotos", "img_testimonio", "img_nombre",
  ]), []);
});

test("un dato imprescindible que falte se nombra", () => {
  const fallos = revisa(COMPLETO, TODOS_LOS_TEXTOS.filter((t) => t !== "dni"));
  assert.deepEqual(fallos, ["falta el dato “dni”"]);
});

test("a una plantilla antigua no se le exige lo que no tiene", () => {
  // Los contratos v1 no llevan estas casillas. No se les puede pedir, y sobre
  // todo: no se puede bloquear una firma por algo que el PDF no trae.
  assert.deepEqual(
    revisaRelleno({
      presentes: new Set(TODOS_LOS_TEXTOS),
      textos: new Set(TODOS_LOS_TEXTOS),
      casillas: new Set(),
    }),
    []
  );
});

// ─────────────────── el Anexo II-A, que no tenía pruebas ───────────────────

test("SIN PEDIR EXPRESAMENTE EMPEZAR HOY, NO SE FIRMA", () => {
  // Es lo único que impide que pida el 100 % dentro de sus catorce días con el
  // servicio ya dado. Les pasa a 6 de las 42 que firmaron antes de que esto
  // existiera.
  const v = bueno();
  delete (v as Record<string, unknown>).reconoce_perdida;
  assert.match(String(validateFields("contrato", v)), /Falta aceptar/);
  assert.match(String(validateFields("contrato", bueno({ reconoce_perdida: false }))), /Falta aceptar/);
});

test("ya no elige cuándo empieza: lo confirma, y es una sola casilla", () => {
  const inicio = fieldsFor("contrato").filter((f) => f.key === "reconoce_perdida");
  assert.equal(inicio.length, 1);
  assert.equal(inicio[0].type, "checkbox");
  assert.equal(inicio[0].required, true);
  // El texto tiene que decir las dos cosas: que lo PIDE y que RECONOCE.
  assert.match(inicio[0].label, /SOLICITO EXPRESAMENTE/);
  assert.match(inicio[0].label, /PIERDO MI DERECHO/);
  assert.match(inicio[0].label, /HOY/);
});

test("el contrato se firma ANTES que la pantalla de bienvenida", () => {
  /*
   * El programa arranca el mismo día del alta. Cada pantalla que se cruza por
   * delante de la firma es una oportunidad de abandonar con el servicio
   * empezado y sin contrato.
   */
  const guard = leer("lib/guard.ts");
  const iContrato = guard.indexOf('redirect("/miembros/contrato")');
  const iBienvenida = guard.indexOf('redirect("/miembros/bienvenida")');
  assert.ok(iContrato > 0 && iBienvenida > 0);
  assert.ok(iContrato < iBienvenida, "el contrato va primero");
  // Y la bienvenida cierra su propia puerta: no se cuela escribiendo la URL.
  assert.match(leer("app/miembros/bienvenida/page.tsx"), /pendingContracts > 0\) redirect\("\/miembros\/contrato"\)/);
});

test("el anexo de salud no pregunta por el pago ni por la imagen", () => {
  // Son documentos distintos: mezclarlos confundiría sobre qué está firmando.
  const claves = fieldsFor("anexo_salud").map((f) => f.key);
  for (const k of ["derechos_imagen", "condicion_cliente", "reconoce_perdida"]) {
    assert.ok(!claves.includes(k), `el anexo de salud no debería preguntar ${k}`);
  }
});

// ──────────────────── pantalla y servidor, la misma regla ────────────────────

test("la pantalla valida con la MISMA función que el servidor", () => {
  /*
   * Antes la pantalla tenía su propia copia de las reglas escrita a mano. Una
   * copia se queda vieja: al añadir la forma de pago, la condición y la imagen,
   * habría dejado pasar lo que el servidor rechaza, y la clienta se habría
   * comido un error en el último clic sin saber qué le faltaba.
   */
  const pantalla = leer("components/ContractSign.tsx");
  assert.match(pantalla, /validateFields\(item\.kind, values/);
  assert.doesNotMatch(pantalla, /Validación básica en cliente/);

  const servidor = leer("app/api/miembros/contrato/firmar/route.ts");
  assert.match(servidor, /validateFields\(tpl\.kind, enviados\)/);
});

test("el contrato con huecos NO se guarda: ni firma, ni PDF, ni fila", () => {
  const s = leer("app/api/miembros/contrato/firmar/route.ts");
  const i = s.indexOf("if (fallosRelleno.length)");
  assert.ok(i > 0, "se ha quitado la comprobación del documento terminado");
  // Tiene que cortar ANTES de subir nada.
  assert.ok(i < s.indexOf("sbUpload("), "primero se revisa, luego se sube");
  const bloque = s.slice(i, i + 1200);
  assert.match(bloque, /status: 409/);
  assert.match(bloque, /No es cosa tuya/, "a la clienta no se le echa la culpa de un fallo nuestro");
  assert.match(bloque, /sendPushToEmails/, "la coach tiene que enterarse");
});

// ───────────── lo que le falta a un contrato YA firmado ─────────────

test("un contrato firmado con todo en regla no tiene pegas", () => {
  assert.deepEqual(pegasDeFirma({
    inicio_servicio: OPCION_INMEDIATO,
    reconoce_perdida: true,
    condicion_cliente: CONDICION_CONSUMIDOR,
    forma_pago: PAGO_UNICO,
    derechos_imagen: IMAGEN_NO,
    relleno_en_sitio: true,
    field_values: { dni: "12345678Z" },
  }), []);
});

test("los 42 firmados hasta ahora salen señalados, y se dice por qué", () => {
  // Esta es la foto exacta de lo que hay en producción: sin forma de pago, sin
  // condición y sin derechos de imagen. Seis de ellos, además, sin la elección
  // del Anexo II-A.
  const comoEstaban = pegasDeFirma({
    inicio_servicio: OPCION_INMEDIATO,
    reconoce_perdida: true,
    condicion_cliente: null,
    forma_pago: null,
    derechos_imagen: null,
    field_values: { dni: "12345678Z" },
  });
  assert.equal(comoEstaban.length, 3);
  assert.match(comoEstaban[0], /cómo se paga/);
});

test("lo más caro va primero: sin petición de inicio conserva los 14 días", () => {
  const pegas = pegasDeFirma({ inicio_servicio: null, forma_pago: null });
  assert.match(pegas[0], /14 días/, "lo que puede costar el importe entero va arriba");
});

test("empezar ya sin reconocer la pérdida también se señala", () => {
  const pegas = pegasDeFirma({
    inicio_servicio: OPCION_INMEDIATO, reconoce_perdida: false,
    condicion_cliente: CONDICION_CONSUMIDOR, forma_pago: PAGO_UNICO, derechos_imagen: IMAGEN_NO,
  });
  assert.match(pegas[0], /sin reconocer la pérdida/);
});

test("un DNI que no cuadra se señala; uno que no está, no se inventa", () => {
  const malo = pegasDeFirma({
    inicio_servicio: OPCION_DIFERIDO, condicion_cliente: CONDICION_CONSUMIDOR,
    forma_pago: PAGO_UNICO, derechos_imagen: IMAGEN_NO, field_values: { dni: "12345678A" },
  });
  assert.deepEqual(malo, ["El documento de identidad no cuadra: revísalo antes de reclamar nada."]);
  const sinDni = pegasDeFirma({
    inicio_servicio: OPCION_DIFERIDO, condicion_cliente: CONDICION_CONSUMIDOR,
    forma_pago: PAGO_UNICO, derechos_imagen: IMAGEN_NO, field_values: {},
  });
  assert.deepEqual(sinDni, []);
});

test("el anexo de salud no se revisa como si fuera un contrato", () => {
  // No tiene forma de pago ni desistimiento: señalarlo sería ruido.
  const pagina = leer("app/miembros/contratos/page.tsx");
  assert.match(pagina, /docKind === "anexo_salud" \? \[\] : pegasDeFirma/);
});

test("las pegas se calculan en el servidor, no en el navegador", () => {
  // La fila lleva IP, navegador y el rastro de la firma. Al navegador solo le
  // baja la lista ya escrita.
  const lista = leer("components/ContratosLista.tsx");
  assert.doesNotMatch(lista, /pegasDeFirma/);
  assert.match(lista, /pegas\?: string\[\]/);
});

test("cambiar la forma de pago de un contrato ya asignado SE GUARDA", () => {
  /*
   * El insert de la asignación ignora los duplicados. Sin una escritura aparte,
   * el botón de «Cambiar» mentía: se elegía otra forma de pago, se guardaba sin
   * dar error, y el contrato seguía con la de antes.
   */
  const asignar = leer("app/api/miembros/contrato/asignar/route.ts");
  assert.match(asignar, /sbUpdate\(\s*\n?\s*"contract_assignments"/);
  assert.match(asignar, /status=eq\.pendiente/, "solo se toca lo que aún no está firmado");
  assert.match(leer("app/api/miembros/clientas/alta/route.ts"), /status=eq\.pendiente/);
});

test("una firma ya hecha no se reescribe nunca", () => {
  // Cambiar la forma de pago de un contrato firmado sería cambiar un documento
  // después de haberlo firmado. El filtro de `pendiente` es lo que lo impide.
  const asignar = leer("app/api/miembros/contrato/asignar/route.ts");
  const i = asignar.indexOf('sbUpdate(');
  const bloque = asignar.slice(i, i + 400);
  assert.match(bloque, /status=eq\.pendiente/);
  assert.doesNotMatch(bloque, /status=eq\.firmado/);
});
