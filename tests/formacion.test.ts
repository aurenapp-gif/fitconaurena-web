/**
 * La formación por módulos.
 *
 * Lo que más se vigila aquí no es que la lista salga bien, sino que una
 * módulo cerrado NO mande sus enlaces al navegador. Un enlace de Vimeo en el
 * HTML se lee desde el código fuente de la página: si viajara, «se abre en la
 * semana 8» sería una frase bonita y nada más.
 *
 * Y queda dicho en los dos sitios —aquí y en pantalla— que el candado es
 * comodidad, no seguridad: lo que impide que un vídeo se reenvíe por WhatsApp
 * lo tiene que hacer Vimeo en su servidor.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import {
  enlaceDeVideo, minutosDeVideo, montarFormacion, resumenModulo, semanaDeApertura,
  semanaDeLaClienta, textoObligatorio, textoOpcional, videoParaVer,
  type ModuloFila, type VideoFila,
} from "../lib/formacion";

const raiz = join(import.meta.dirname ?? ".", "..");
const leer = (p: string) => readFileSync(join(raiz, p), "utf8");
/**
 * El fuente sin comentarios.
 *
 * Igual que en tests/ver-como.test.ts: las comprobaciones de abajo buscan
 * nombres de función en el archivo entero, y nombrarlos en un comentario para
 * explicar por qué NO se usan es legítimo. Se mira solo lo que se ejecuta.
 */
const soloCodigo = (p: string) =>
  leer(p)
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/(^|[^:\w])\/\/.*$/gm, "$1");

const MODULOS: ModuloFila[] = [
  { id: "s1", title: "Empieza aquí", description: "Lo primero.", position: 0, unlock_week: null },
  { id: "s2", title: "Entrenamiento", description: null, position: 1, unlock_week: null },
  { id: "s3", title: "Mentalidad", description: null, position: 2, unlock_week: 8 },
];
const VIDEOS: VideoFila[] = [
  { id: "v1", section_id: "s1", title: "Cómo funciona", description: null, url: "https://vimeo.com/1230178643/2b6fe4e656", minutes: 4, position: 0 },
  { id: "v2", section_id: "s1", title: "Qué te voy a pedir", description: null, url: "https://vimeo.com/1230178676/603f138a62", minutes: 6, position: 1 },
  { id: "v3", section_id: "s2", title: "Cómo calentar", description: "Movilidad.", url: "https://vimeo.com/1230178688", minutes: 7, position: 0 },
  { id: "v4", section_id: "s3", title: "La semana mala", description: null, url: "https://vimeo.com/1230178699/aa11bb22", minutes: 9, position: 0 },
];

const monta = (semana: number, vistos: string[] = []) =>
  montarFormacion({ modulos: MODULOS, videos: VIDEOS, vistos, semana });

test("UN MÓDULO CERRADO NO MANDA SUS ENLACES AL NAVEGADOR", () => {
  const f = monta(3);
  const cerrado = f.modulos.find((s) => s.id === "s3");
  assert.ok(cerrado, "falta el módulo cerrado");
  assert.equal(cerrado.abierto, false);
  for (const v of cerrado.videos) {
    assert.equal(v.reproductor, null, `«${v.titulo}» viaja con su enlace puesto`);
  }
  // Y el identificador del vídeo tampoco aparece en ninguna dirección.
  const crudo = JSON.stringify(f);
  assert.ok(!crudo.includes("1230178699"), "el identificador de Vimeo del vídeo cerrado viaja igualmente");
  assert.ok(!crudo.includes("aa11bb22"), "la llave del vídeo cerrado viaja igualmente");
});

test("por la dirección directa tampoco se entra a lo que no toca", () => {
  // Esta es la segunda cerradura: sin ella, quien supiera el enlace de la
  // pantalla vería en la semana 1 lo que se abre en la 8.
  assert.equal(videoParaVer(monta(3), "v4"), null);
  const enLa9 = videoParaVer(monta(9), "v4");
  assert.ok(enLa9, "en la semana 9 sí debería poder verlo");
  assert.match(enLa9.video.reproductor ?? "", /player\.vimeo\.com\/video\/1230178699/);
});

test("la llave de un vídeo privado llega al reproductor", () => {
  // Un vídeo privado de Vimeo lleva un segundo trozo detrás que es su llave.
  // Sin pasarla, el reproductor devuelve un vídeo que no se puede ver, y el
  // fallo parece del móvil de la clienta.
  const f = monta(1);
  const v = f.modulos[0].videos[0];
  assert.match(v.reproductor ?? "", /h=2b6fe4e656/);
  // Y uno sin llave no se inventa ninguna.
  const sinLlave = f.modulos[1].videos[0];
  assert.doesNotMatch(sinLlave.reproductor ?? "", /h=/);
});

test("el progreso solo cuenta lo que ya puede ver", () => {
  // Si contara los cuatro, en la semana 1 le diría «0 de 4» con uno fuera de
  // su alcance: un número que no puede subir desanima en vez de guiar.
  const f = monta(3, ["v1"]);
  assert.equal(f.total, 3);
  assert.equal(f.vistos, 1);
  assert.equal(f.pct, 33);
});

test("un vídeo visto hace meses sigue contando cuando su módulo se abre", () => {
  const f = monta(9, ["v1", "v4"]);
  assert.equal(f.total, 4);
  assert.equal(f.vistos, 2);
});

test("el orden es el que puso la coach, no el del alfabeto", () => {
  const revuelto = montarFormacion({
    modulos: [MODULOS[2], MODULOS[0], MODULOS[1]],
    // Revueltos los tres módulos y revueltos sus vídeos. Cada módulo lleva los
    // suyos: uno sin vídeos no se enseña, y aquí se mira el orden.
    videos: [VIDEOS[3], VIDEOS[1], VIDEOS[0], VIDEOS[2]],
    vistos: [],
    semana: 1,
  });
  assert.deepEqual(revuelto.modulos.map((s) => s.id), ["s1", "s2", "s3"]);
  assert.deepEqual(revuelto.modulos[0].videos.map((v) => v.id), ["v1", "v2"]);
  // Y el número que se enseña es la posición, no un dato guardado.
  assert.deepEqual(revuelto.modulos.map((s) => s.numero), [1, 2, 3]);
});

test("el resumen de un módulo no inventa lo que no sabe", () => {
  const f = monta(3, ["v1", "v2"]);
  assert.match(resumenModulo(f.modulos[0]), /2 vídeos · 10 min · completado/);
  assert.match(resumenModulo(f.modulos[1]), /sin empezar/);
  assert.match(resumenModulo(f.modulos[2]), /se abre en la semana 8/);
});

/*
 * El índice se escribe entero antes de grabar: la coach crea «Procesos» hoy y
 * sube sus vídeos la semana que viene. Mientras tanto, a una clienta no se le
 * enseña el módulo, porque «Procesos · 0 vídeos» no parece un adelanto, parece
 * que la pantalla está rota.
 */
const VACIO: ModuloFila = { id: "s4", title: "Procesos", description: null, position: 3, unlock_week: null };

test("un módulo sin vídeos todavía no existe para ella", () => {
  const f = montarFormacion({ modulos: [...MODULOS, VACIO], videos: VIDEOS, vistos: [], semana: 1 });
  assert.equal(f.modulos.find((m) => m.id === "s4"), undefined, "le sale un módulo vacío");
  // Y uno cerrado y vacío tampoco se cuela por el otro lado.
  const soloVacios = montarFormacion({
    modulos: [VACIO, { ...VACIO, id: "s5", unlock_week: 8 }],
    videos: [], vistos: [], semana: 1,
  });
  assert.deepEqual(soloVacios.modulos, []);
  assert.equal(soloVacios.total, 0);
});

test("los números que ella lee no saltan por un módulo vacío", () => {
  // «Procesos» se cuela en medio, sin vídeos: ella sigue leyendo 1, 2, 3.
  const enMedio: ModuloFila = { ...VACIO, position: 1 };
  const f = montarFormacion({ modulos: [...MODULOS, enMedio], videos: VIDEOS, vistos: [], semana: 9 });
  assert.deepEqual(f.modulos.map((m) => m.numero), [1, 2, 3]);
  assert.deepEqual(f.modulos.map((m) => m.id), ["s1", "s2", "s3"]);
});

test("la primera semana es la 1, no la 0", () => {
  const hoy = new Date("2026-03-01T12:00:00Z");
  assert.equal(semanaDeLaClienta("2026-03-01T09:00:00Z", hoy), 1);
  // Siete días justos ya es la semana 2; seis todavía no.
  assert.equal(semanaDeLaClienta("2026-02-23T09:00:00Z", hoy), 1);
  assert.equal(semanaDeLaClienta("2026-02-22T09:00:00Z", hoy), 2);
  assert.equal(semanaDeLaClienta("2026-01-04T09:00:00Z", hoy), 9);
  // Sin fecha de alta, o con una del futuro, se queda en la 1: lo prudente es
  // dejar abierto solo lo que está abierto desde el principio.
  assert.equal(semanaDeLaClienta(null, hoy), 1);
  assert.equal(semanaDeLaClienta("", hoy), 1);
  assert.equal(semanaDeLaClienta("no es una fecha", hoy), 1);
  assert.equal(semanaDeLaClienta("2026-06-01T09:00:00Z", hoy), 1);
});

test("un enlace que no es un vídeo no se guarda", () => {
  assert.equal(enlaceDeVideo(""), null);
  assert.equal(enlaceDeVideo("   "), null);
  assert.equal(enlaceDeVideo("https://fitconaurena.com/no-soy-un-video"), null);
  assert.equal(enlaceDeVideo(42), null);
  // Se guarda tal cual lo pega ella, no la dirección del reproductor: así se
  // puede volver a abrir el vídeo en Vimeo desde el panel.
  const ok = enlaceDeVideo("  https://vimeo.com/1230178643/2b6fe4e656  ");
  assert.equal(ok?.url, "https://vimeo.com/1230178643/2b6fe4e656");
});

test("los números raros se descartan en vez de guardarse", () => {
  // La semana 1 es «siempre abierto» y eso se guarda como null, no como 1.
  assert.equal(semanaDeApertura(1), null);
  assert.equal(semanaDeApertura(""), null);
  assert.equal(semanaDeApertura(null), null);
  assert.equal(semanaDeApertura("8"), 8);
  assert.equal(semanaDeApertura(99), null);
  assert.equal(semanaDeApertura(2.5), null);
  // Un vídeo de diez horas es un error de tecleo.
  assert.equal(minutosDeVideo(7), 7);
  assert.equal(minutosDeVideo(0), null);
  assert.equal(minutosDeVideo(9999), null);
  assert.equal(minutosDeVideo(""), null);
});

test("un título vacío no pasa, y uno largo se recorta", () => {
  assert.equal(textoObligatorio("  "), null);
  assert.equal(textoObligatorio(null), null);
  assert.equal(textoObligatorio("Cómo calentar"), "Cómo calentar");
  assert.equal(textoObligatorio("x".repeat(500))?.length, 120);
  // Opcional vacío es null, no cadena vacío: así no se guarda basura.
  assert.equal(textoOpcional(""), null);
  assert.equal(textoOpcional("  algo  "), "algo");
});

test("las rutas de la formación comprueban quién llama", () => {
  const panel = leer("app/api/miembros/formacion/route.ts");
  assert.match(panel, /verifySession/, "no mira la sesión");
  assert.match(panel, /puedeGestionarClientas/, "no comprueba que sea del equipo");
  assert.match(panel, /status: 403/, "no rechaza a quien no debe");
  // Y queda apuntado quién tocó la formación.
  assert.match(panel, /logActivity\(q\.me, "formacion_editada"/);

  const visto = soloCodigo("app/api/miembros/formacion/visto/route.ts");
  assert.match(visto, /verifySession/);
  // MIRAR NO ES SER ELLA: una ruta que guarda no puede usar la suplantación,
  // o lo que pulsara la coach mirando se le apuntaría a la clienta.
  assert.doesNotMatch(visto, /requireMember|vistaComo/);
});

test("el panel avisa de que un vídeo oculto en Vimeo no es un vídeo privado", () => {
  /*
   * El enlace acaba en el HTML de la página y se puede reenviar. Es una
   * decisión de negocio —cuesta un plan de pago de Vimeo— y por eso tiene que
   * estar dicho donde se pegan los enlaces, no solo en un comentario.
   */
  const panel = leer("components/GestionarFormacion.tsx");
  assert.match(panel, /no es un vídeo privado/);
  assert.match(panel, /Specific domains/);
  assert.match(panel, /Hide from Vimeo/);
  // Y en el fichero de la base de datos, que es lo primero que se ejecuta.
  assert.match(leer("supabase/formacion.sql"), /no es un vídeo privado/);
});

test("la pantalla del reproductor no se cree lo que le llega por la dirección", () => {
  const pagina = leer("app/miembros/formacion/[id]/page.tsx");
  assert.match(pagina, /videoParaVer\(f, params\.id\)/);
  assert.match(pagina, /notFound\(\)/);
});

test("las tres tablas nuevas están en el diagnóstico de SQL pendiente", () => {
  // Si no estuvieran, la formación fallaría en producción sin que nada lo
  // dijera: la pantalla sabe explicarlo, pero solo si alguien entra a verla.
  const diag = leer("supabase/00-QUE-FALTA.sql");
  for (const t of ["training_sections", "training_videos", "training_views"]) {
    assert.ok(diag.includes(`('${t}')`), `el diagnóstico no comprueba ${t}`);
  }
});

test("ninguna ruta nueva se ha colado en la lista de las que suplantan", () => {
  // La misma propiedad que vigila tests/ver-como.test.ts, comprobada aquí
  // sobre las rutas de la formación por si se añade alguna más.
  const dir = "app/api/miembros/formacion";
  const rutas: string[] = [];
  const recorrer = (d: string) => {
    for (const e of readdirSync(join(raiz, d), { withFileTypes: true })) {
      if (e.isDirectory()) recorrer(join(d, e.name));
      else if (e.name === "route.ts") rutas.push(join(d, e.name));
    }
  };
  recorrer(dir);
  assert.ok(rutas.length >= 2, `pocas rutas encontradas: ${rutas.length}`);
  for (const r of rutas) {
    assert.doesNotMatch(soloCodigo(r), /\brequireMember\b|\bvistaComo\b/, `${r} guardaría a nombre de la clienta`);
  }
});
