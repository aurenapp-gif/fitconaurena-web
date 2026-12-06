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
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const raizRepo = join(import.meta.dirname ?? ".", "..");
const ejecutar = (orden: string) => execSync(orden, { cwd: raizRepo, encoding: "utf8" });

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

test("la marca es rosa y amarillo", () => {
  // El color es decisión de negocio, no de diseño: no se cambia de tapadillo.
  // Damian pidió amarillo y rosa (paleta «miel y rosa») el 6/12/2026.
  assert.match(raiz, /--c-brand: 214 46 99;/, "el rosa de marca ha cambiado");
  assert.match(raiz, /--c-accent: 255 201 60;/, "el amarillo de marca ha cambiado");
});

test("el amarillo nunca lleva texto blanco encima", () => {
  /*
   * #FFC93C con blanco encima da 1,6:1 de contraste: las palabras
   * desaparecen. Con `ink` da 11:1. Es el único error que este color permite
   * cometer, así que se vigila aquí y no en una revisión a ojo.
   */
  const fuentes = ejecutar("grep -rlE 'bg-accent' --include=*.tsx app components || true");
  for (const f of fuentes.split("\n").filter(Boolean)) {
    const codigo = readFileSync(join(raizRepo, f), "utf8");
    for (const linea of codigo.split("\n")) {
      if (!linea.includes("bg-accent")) continue;
      assert.doesNotMatch(
        linea,
        /bg-accent(-soft)?\b[^"'`]*\btext-white\b/,
        `${f}: texto blanco sobre amarillo — ilegible\n  ${linea.trim()}`,
      );
    }
  }
});

test("no queda ningún azul de la marca anterior", () => {
  // El azul vivía escrito a mano en SVGs, sombras y plantillas de correo.
  // Si vuelve a aparecer uno, es que se ha copiado de un sitio viejo.
  const sueltos = ejecutar(
    "grep -rlE '#1CA0E3|#0E6E9E|#5FB4EE|#3B9EE5' --include=*.tsx --include=*.ts --include=*.css app components lib || true",
  );
  assert.equal(sueltos.trim(), "", `quedan azules de la marca anterior en:\n${sueltos}`);
});
