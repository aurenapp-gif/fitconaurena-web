/**
 * Quedarse sin saldo no es un fallo del programa.
 *
 * Llega como un 400 corriente, igual que un dato mal mandado, así que sin
 * mirarlo se confunde con un error nuestro y se reintenta veinte veces para
 * nada. La diferencia importa: esto no se arregla reintentando, se arregla
 * recargando.
 *
 * Desde que se borraron FitAI y las herramientas, lo único que llama a un
 * modelo es leer un plan, y eso lo hace la coach.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { esSinCredito } from "../lib/ia";

const leer = (p: string) => readFileSync(join(import.meta.dirname ?? ".", "..", p), "utf8");

/** Tal y como lo devuelve el SDK de Anthropic. */
const sinCredito = {
  status: 400,
  error: {
    type: "error",
    error: {
      type: "invalid_request_error",
      message: "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.",
    },
  },
};

test("se reconoce el 400 de «no queda saldo»", () => {
  assert.equal(esSinCredito(sinCredito), true);
});

test("un 400 cualquiera NO se confunde con quedarse sin saldo", () => {
  assert.equal(
    esSinCredito({ status: 400, error: { error: { message: "max_tokens: must be greater than 0" } } }),
    false,
    "eso sí es un fallo nuestro y hay que verlo en los registros"
  );
});

test("ni un corte de red ni una clave mal puesta", () => {
  assert.equal(esSinCredito({ status: 401, error: { error: { message: "invalid x-api-key" } } }), false);
  assert.equal(esSinCredito({ status: 429, error: { error: { message: "rate limit" } } }), false);
  assert.equal(esSinCredito(new Error("fetch failed")), false);
  assert.equal(esSinCredito(null), false);
  assert.equal(esSinCredito(undefined), false);
});

test("leer un plan pide el esfuerzo a mano, no el que venga de serie", () => {
  // Opus 5 venía en «alto» y el 5.5 en «medio»: sin decirlo, el cambio de
  // modelo habría bajado en silencio el cuidado con que se copian gramos.
  const planes = leer("lib/planes.ts");
  assert.match(planes, /const MODELO_LECTURA = "claude-opus-5-5";/);
  assert.match(planes, /effort: "high",/);
});
