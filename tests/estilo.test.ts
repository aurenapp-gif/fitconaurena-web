/**
 * La forma de la interfaz vive en tokens, como los colores.
 *
 * Antes cada clase llevaba su redondeo escrito a mano («rounded-[13px]»,
 * «rounded-[14px]») y no había sombras. Con tokens, cambiar el aspecto de
 * todo el programa es tocar un sitio: es lo que hace baratas las fases que
 * vienen detrás.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dirname ?? ".", "..", "app/globals.css"), "utf8");
const raiz = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));

test("la forma está en tokens, junto a los colores", () => {
  for (const t of ["--r-card", "--r-btn", "--r-pill", "--sh-card", "--sh-raise"]) {
    assert.ok(raiz.includes(t), `falta el token ${t}`);
  }
});

test("las clases usan los tokens, no números sueltos", () => {
  const bloque = css.slice(css.indexOf(".btn-brand"));
  for (const c of [".btn-brand", ".btn-outline", ".card", ".card-dark"]) {
    const i = css.indexOf(c + " {");
    assert.ok(i > 0, `no encuentro ${c}`);
    const cuerpo = css.slice(i, css.indexOf("}", i));
    assert.match(cuerpo, /border-radius: var\(--r-(card|btn)\)/, `${c} no usa el token de redondeo`);
  }
  assert.doesNotMatch(bloque.slice(0, 2000), /rounded-\[1[34]px\]/, "queda un redondeo escrito a mano");
});

test("hay un control segmentado común", () => {
  // «Este mes · 7 d · 14 d». Hasta ahora cada pantalla se lo inventaba.
  assert.match(css, /\.pill-group \{/);
  assert.match(css, /\.pill\[aria-pressed="true"\]/);
});

test("la marca sigue siendo azul", () => {
  // La referencia que inspiró esto es de otra marca, que usa coral. El color
  // es decisión de negocio, no de diseño: no se cambia de tapadillo.
  assert.match(raiz, /--c-brand: 59 158 229;/);
});
