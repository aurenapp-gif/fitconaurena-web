/**
 * Lo que se cae en producción y nadie ve.
 *
 * Tres fallos distintos con la misma forma: algo falla en silencio y el único
 * rastro queda en unos registros que nadie lee. Los tres salieron de mirar los
 * errores reales de Vercel, no de imaginar casos.
 *
 *  1. La lectura de un plan se pasaba del minuto de Vercel porque el tope era
 *     POR INTENTO y el SDK reintenta dos veces: 30+30+30.
 *  2. Los avisos de un comunicado salían todos a la vez y Resend cortaba:
 *     «[comunicados] 11 avisos fallaron».
 *  3. A una clienta con el acceso retirado la pantalla la bloqueaba, pero el
 *     enlace directo del plan le seguía sirviendo el PDF.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { topeModelo, TOPE_CLIENTA_MS } from "../lib/ia";
import { enviarPorTandas, motivoDeFallo } from "../lib/mailer";

const raiz = join(import.meta.dirname ?? ".", "..");
const leer = (f: string) => readFileSync(join(raiz, f), "utf8");

// ───────────────────────── 1. el minuto de Vercel ─────────────────────────

test("el tope del modelo apaga los reintentos, que es lo que lo triplicaba", () => {
  assert.deepEqual(topeModelo(30_000), { timeout: 30_000, maxRetries: 0 });
});

test("el tope de la clienta cabe en el minuto con margen para contestarle", () => {
  assert.ok(TOPE_CLIENTA_MS <= 45_000, "no deja hueco para responder antes de los 60 s");
});

test("todas las llamadas al modelo llevan tope", () => {
  for (const f of [
    "lib/planes.ts",
    "app/api/miembros/fitai/route.ts",
    "app/api/miembros/herramientas/route.ts",
  ]) {
    const s = leer(f);
    assert.ok(s.includes("messages.stream("), `${f} ya no llama al modelo: revisa esta prueba`);
    assert.match(s, /topeModelo\(/, `${f} llama al modelo sin tope: se comerá el minuto entero`);
  }
});

// ──────────────────────── 2. los avisos en tromba ────────────────────────

test("los envíos salen de dos en dos, no todos a la vez", async () => {
  const momentos: number[] = [];
  const lista = [1, 2, 3, 4, 5, 6];
  const t0 = Date.now();
  const r = await enviarPorTandas(lista, async () => { momentos.push(Date.now() - t0); });

  assert.equal(r.enviados, 6);
  assert.equal(r.fallidos.length, 0);
  assert.equal(r.pendientes.length, 0);
  // Tres tandas de dos: la tercera no puede empezar antes de los dos segundos.
  assert.ok(momentos[4] >= 2000, `la tercera tanda salió a los ${momentos[4]} ms: va demasiado rápido`);
});

test("un envío que falla no se lleva por delante a los demás, y se sabe cuál y por qué", async () => {
  const r = await enviarPorTandas(["a", "mal", "c"], async (x) => {
    if (x === "mal") throw Object.assign(new Error("Resend send failed (422)"), { status: 422 });
  });
  assert.equal(r.enviados, 2);
  assert.deepEqual(r.fallidos, [{ item: "mal", motivo: "dirección rechazada" }]);
});

test("el motivo dice qué hacer, no el texto crudo de Resend", () => {
  // Los registros de producción del 30 de noviembre cerraron el envío en 2,7 s
  // con once fallos: demasiado rápido para ser el límite de envío, que se
  // reintenta con espera. Eso apunta a direcciones rechazadas, no a saturación.
  // Sin el motivo delante no había forma de distinguirlo.
  assert.equal(motivoDeFallo(Object.assign(new Error("x"), { status: 429 })), "límite de envío alcanzado");
  assert.equal(motivoDeFallo(Object.assign(new Error("x"), { status: 422 })), "dirección rechazada");
  assert.equal(motivoDeFallo(Object.assign(new Error("x"), { status: 403 })), "dirección bloqueada");
  assert.equal(motivoDeFallo(Object.assign(new Error("x"), { status: 503 })), "avería del servicio de correo");
  assert.equal(motivoDeFallo(new Error("socket hang up")), "no respondió");
  // Y nunca se enseña el texto de dentro.
  assert.ok(!motivoDeFallo(new Error("Resend send failed (422): {secreto}")).includes("secreto"));
});

test("con presupuesto agotado, lo que queda se devuelve en vez de perderse", async () => {
  const r = await enviarPorTandas([1, 2, 3, 4, 5, 6], async () => {}, { presupuestoMs: 1 });
  assert.ok(r.enviados <= 2, "debería haber parado en la primera tanda");
  assert.ok(r.pendientes.length >= 4, "lo que no cupo tiene que volver como pendiente");
});

test("el comunicado usa el envío a ritmo y dice a quién no le llegó", () => {
  const s = leer("app/api/miembros/comunicados/route.ts");
  assert.match(s, /enviarPorTandas\(/, "sigue enviando en tromba");
  assert.ok(!/Promise\.allSettled\(\s*\n?\s*members\.map/.test(s), "queda el envío antiguo");
  assert.match(s, /sinAviso/, "no devuelve a quién se quedó sin aviso");
  for (const f of ["components/AnnouncementForm.tsx", "components/GroupCallForm.tsx"]) {
    assert.match(leer(f), /parteDeEnvio/, `${f} no enseña a quién no le llegó`);
  }
});

// ─────────────────────── 3. el acceso retirado ───────────────────────

test("el enlace directo del plan y de las fotos respeta el acceso retirado", () => {
  for (const f of [
    "app/api/miembros/plan/[id]/route.ts",
    "app/api/miembros/checkin/foto/[id]/route.ts",
  ]) {
    const s = leer(f);
    assert.match(s, /isAccessRevoked/, `${f} sirve el archivo a quien ya no tiene acceso`);
  }
});

test("la comprobación solo le toca a ella, no a la coach", () => {
  const s = leer("app/api/miembros/plan/[id]/route.ts");
  assert.match(s, /suyo && \(await isAccessRevoked\(me\)\)/, "bloquearía también a quien gestiona clientas");
});
