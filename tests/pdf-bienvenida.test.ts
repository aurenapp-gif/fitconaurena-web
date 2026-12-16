/**
 * EL PLAN DE ACCIÓN QUE RECIBE UNA CLIENTA NUEVA: el PDF y el correo que lo lleva.
 *
 * Dos cosas pueden romper esto sin que nadie se entere hasta que una clienta
 * que acaba de pagar abre su bandeja:
 *
 *  1. UN CARÁCTER QUE HELVETICA NO SABE ESCRIBIR. La fuente estándar del PDF
 *     solo escribe Latin-1. Un emoji o una comilla tipográfica pegados desde
 *     el documento de la coach no salen feos: revientan la generación entera.
 *  2. UNA PALABRA QUE SE PIERDE AL LIMPIAR. Peor que lo anterior, porque no
 *     avisa: el PDF sale, pero le falta una frase de lo que ella escribió.
 *
 * Y una tercera, de correo: que el adjunto se caiga y arrastre con él el
 * enlace de acceso.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { limpio, pdfBienvenida, NOMBRE_PDF } from "../lib/pdf-bienvenida";
import {
  APERTURA, APERTURA_2, CIERRE_ANTES, CIERRE_DESPUES, CIERRE_FUERTE, CIERRE_TITULO,
  CIERRE_ULTIMA, CITA, DESPEDIDA_1, DESPEDIDA_2, ENCABEZADO, ENHORABUENA,
  PASOS, PLAN_ENTRADA, PLAN_TITULO,
} from "../lib/bienvenida-texto";

/** Todo el texto del documento, en una lista plana. */
function todoElTexto(): string[] {
  return [
    ENCABEZADO, ENHORABUENA, PLAN_TITULO, CIERRE_TITULO, CITA, CIERRE_FUERTE,
    CIERRE_ULTIMA, DESPEDIDA_1, DESPEDIDA_2,
    ...APERTURA, ...APERTURA_2, ...PLAN_ENTRADA, ...CIERRE_ANTES, ...CIERRE_DESPUES,
    ...PASOS.flatMap((p) => [
      p.titulo,
      ...p.cuerpo.map((l) => (l.tipo === "li" ? `${l.fuerte} ${l.texto}` : l.texto)),
    ]),
  ];
}

test("las comillas angulares se quedan: son el nombre de un módulo", () => {
  // El `limpio` de los expedientes las aplana a comillas rectas. Este no, y es
  // a propósito: «CAMINO AL OBJETIVO» se llama así en la formación.
  assert.equal(limpio("el módulo «Camino al objetivo»"), "el módulo «Camino al objetivo»");
  assert.ok(PASOS.some((p) => p.titulo.includes("«")), "ya no hay ningún módulo entre comillas angulares");
});

test("los emoji se quitan en vez de reventar el PDF", () => {
  assert.equal(limpio("Bienvenida 💙 a FITCON"), "Bienvenida a FITCON");
});

test("las comillas y rayas del móvil se cambian por las que sabe escribir", () => {
  assert.equal(limpio("ella dijo: “no”… —nunca—"), 'ella dijo: "no"... -nunca-');
});

test("las tildes, la eñe y el símbolo de registrado se quedan: son Latin-1", () => {
  assert.equal(limpio("FITCON® añade más proteína"), "FITCON® añade más proteína");
});

test("al limpiar su texto no se pierde ni una palabra", () => {
  // El riesgo de verdad no es que el PDF reviente, que se ve: es que salga
  // entero con una frase menos porque un carácter raro se llevó una palabra.
  for (const texto of todoElTexto()) {
    const antes = texto.replace(/[“”«»‘’—–…]/g, " ").split(/\s+/).filter(Boolean).length;
    const despues = limpio(texto).replace(/[“”«»‘’—–]/g, " ").split(/\s+/).filter(Boolean).length;
    assert.equal(despues, antes, `se han perdido palabras en: ${texto.slice(0, 60)}...`);
  }
});

test("todo su texto se puede escribir con la fuente del PDF", () => {
  for (const texto of todoElTexto()) {
    const malos = limpio(texto).split("").filter((c) => !/[\x09\x0A\x0D\x20-\x7E¡-ÿ]/.test(c));
    assert.deepEqual(malos, [], `caracteres que Helvetica no escribe en: ${texto.slice(0, 60)}...`);
  }
});

test("los pasos van del 1 al 6 sin saltos", () => {
  // El número lo pintan el PDF (en su círculo rosa) y el correo (en su lista).
  // Ninguno de los dos lo calcula: lo leen de aquí.
  assert.deepEqual(PASOS.map((p) => p.n), [1, 2, 3, 4, 5, 6]);
});

test("sale un PDF de verdad y no ocupa lo que no debe", async () => {
  const bytes = await pdfBienvenida();
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString(), "%PDF-");
  assert.ok(bytes.length > 4000, "el PDF ha salido vacío");
  // Va pegado a un correo: si un día pesa megas, es que algo se ha colado.
  assert.ok(bytes.length < 400_000, `el PDF pesa ${bytes.length} bytes`);
  assert.match(NOMBRE_PDF, /\.pdf$/);
});

/** Captura lo que se le manda a Resend sin que salga ningún correo. */
async function correoDePrueba(fn: () => Promise<void>): Promise<Record<string, unknown>> {
  const fetchReal = globalThis.fetch;
  const claveReal = process.env.RESEND_API_KEY;
  let payload: Record<string, unknown> = {};
  process.env.RESEND_API_KEY = "re_test";
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    assert.equal(String(url), "https://api.resend.com/emails");
    payload = JSON.parse(String(init?.body ?? "{}"));
    return new Response("{}", { status: 200 });
  }) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = fetchReal;
    if (claveReal === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = claveReal;
  }
  return payload;
}

test("el correo del alta lleva el plan de acción y el PDF pegado", async () => {
  const { sendWelcomeEmail } = await import("../lib/mailer");
  const p = await correoDePrueba(() => sendWelcomeEmail("clienta@example.com", "https://x.test/entrar"));

  const html = String(p.html);
  const text = String(p.text);
  for (const paso of PASOS) {
    assert.ok(html.includes(paso.titulo), `falta en el correo el paso ${paso.n}`);
    assert.ok(text.includes(paso.titulo), `falta en la versión de texto el paso ${paso.n}`);
  }
  assert.ok(html.includes("https://x.test/entrar"), "el correo se ha quedado sin enlace de acceso");

  const adjuntos = p.attachments as { filename: string; content: string }[];
  assert.equal(adjuntos.length, 1);
  assert.equal(adjuntos[0].filename, NOMBRE_PDF);
  assert.equal(Buffer.from(adjuntos[0].content, "base64").subarray(0, 5).toString(), "%PDF-");
});

test("si el PDF fallara, el correo saldría igual con su enlace", async () => {
  // Es la regla que no se ve en el código de arriba y la que de verdad
  // importa: el adjunto es un extra, el enlace de acceso no.
  const fuente = await import("node:fs").then((fs) => fs.readFileSync("lib/mailer.ts", "utf8"));
  const adjunto = fuente.slice(fuente.indexOf("async function adjuntoPlan"));
  assert.match(adjunto, /catch[\s\S]{0,200}return \[\]/);
});
