/**
 * Los enlaces de los vídeos del onboarding.
 *
 * Aquí se pega un enlace a mano, así que lo importante es que se entiendan
 * todas las formas en que se copia uno —de Vimeo y de YouTube— y que un vídeo
 * privado de Vimeo se abra: esos llevan una llave detrás del número y sin
 * pasársela al reproductor sale un cuadro negro.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { fuenteDeVideo, urlDeReproductor, ONBOARDING, onboardingDisponible } from "../lib/onboarding";

test("un enlace normal de Vimeo", () => {
  assert.deepEqual(fuenteDeVideo("https://vimeo.com/123456789"), { plataforma: "vimeo", id: "123456789", hash: null });
  assert.deepEqual(fuenteDeVideo("vimeo.com/123456789"), { plataforma: "vimeo", id: "123456789", hash: null });
  assert.deepEqual(fuenteDeVideo("123456789"), { plataforma: "vimeo", id: "123456789", hash: null });
});

test("un vídeo privado de Vimeo conserva su llave", () => {
  const f = fuenteDeVideo("https://vimeo.com/123456789/a1b2c3d4e5");
  assert.deepEqual(f, { plataforma: "vimeo", id: "123456789", hash: "a1b2c3d4e5" });
  assert.match(urlDeReproductor(f!), /h=a1b2c3d4e5/, "sin la llave, el vídeo privado no abre");
});

test("los enlaces de YouTube, en todas sus formas", () => {
  for (const u of [
    "https://youtu.be/dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "dQw4w9WgXcQ",
  ]) {
    assert.deepEqual(fuenteDeVideo(u), { plataforma: "youtube", id: "dQw4w9WgXcQ" }, u);
  }
});

test("lo que no es un vídeo no se cuela", () => {
  for (const basura of ["", "   ", "https://fitconaurena.com", "hola", "https://vimeo.com/", "12345"]) {
    assert.equal(fuenteDeVideo(basura), null, JSON.stringify(basura));
  }
});

test("el reproductor de Vimeo va sin adornos y sin rastrear", () => {
  const url = urlDeReproductor(fuenteDeVideo("https://vimeo.com/987654321")!);
  assert.match(url, /^https:\/\/player\.vimeo\.com\/video\/987654321\?/);
  for (const trozo of ["title=0", "byline=0", "portrait=0", "dnt=1", "playsinline=1"]) {
    assert.ok(url.includes(trozo), `falta ${trozo}`);
  }
});

test("un vídeo sin enlace todavía no se enseña", () => {
  assert.equal(ONBOARDING.length, 5, "primeros pasos, canales de contacto, dudas semanales, estrategia y KPIs");
  const sinEnlace = ONBOARDING.filter((v) => !v.url);
  assert.equal(
    onboardingDisponible().length, ONBOARDING.length - sinEnlace.length,
    "se enseñan solo los que ya tienen vídeo: así se pueden subir de uno en uno"
  );
  for (const v of ONBOARDING) {
    assert.ok(v.id && v.titulo && v.descripcion, "cada uno con su título y su línea");
  }
});

test("el onboarding desde un módulo del panel: su orden, sus títulos y lo visto sigue visto", async () => {
  const { onboardingDesdeModulo, vistoOnboarding } = await import("../lib/onboarding");
  const respaldo = [
    { id: "primeros-pasos", titulo: "A", descripcion: "a", url: "https://vimeo.com/1257329210" },
    { id: "canales-contacto", titulo: "B", descripcion: "b", url: "https://vimeo.com/1257330021", formato: "4:3" as const },
  ];
  const filas = [
    { id: "11111111-1111-4111-8111-111111111111", title: "Canales (renombrado)", description: null, url: "vimeo.com/1257330021", position: 2 },
    { id: "22222222-2222-4222-8222-222222222222", title: "Primeros pasos", description: "Empieza aquí", url: "https://vimeo.com/1257329210", position: 1 },
    { id: "33333333-3333-4333-8333-333333333333", title: "Nuevo", description: null, url: "https://vimeo.com/999999999", position: 3 },
    { id: "44444444-4444-4444-8444-444444444444", title: "Roto", description: null, url: "no es un vídeo", position: 4 },
  ];
  const v = onboardingDesdeModulo(filas, respaldo);
  assert.deepEqual(v.map((x) => x.titulo), ["Primeros pasos", "Canales (renombrado)", "Nuevo"], "en su orden y sin el roto");
  assert.equal(v[1].formato, "4:3", "el formato del respaldo se conserva");
  assert.equal(v[0].alias, "primeros-pasos");
  assert.equal(v[2].alias, undefined, "uno nuevo no hereda nada");
  const vistos = new Set(["primeros-pasos"]);
  assert.equal(vistoOnboarding(v[0], vistos), true, "quien lo vio antes no tiene que volver a verlo");
  assert.equal(vistoOnboarding(v[1], vistos), false);
  assert.equal(vistoOnboarding(v[2], new Set([v[2].id])), true);
});
