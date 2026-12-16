/**
 * La formación: los vídeos del programa, ordenados por módulos.
 *
 * Aquí está la lógica y nada más —ni base de datos ni pantallas— para poder
 * probarla sola. Las pantallas le pasan lo que han leído y esto decide qué ve
 * cada clienta.
 *
 * Un MÓDULO es lo que ella ve como un apartado —Onboarding, Camino al
 * objetivo, Procesos, Extras— y dentro van sus vídeos. En la base de datos la
 * tabla se sigue llamando `training_sections`: renombrarla sería una migración
 * y no cambia ni una palabra de lo que se lee en pantalla.
 *
 * TRES COSAS QUE NO SON DECORATIVAS:
 *
 *  · UN MÓDULO CERRADO NO MANDA SUS ENLACES AL NAVEGADOR. No basta con no
 *    dibujarlo: un enlace de Vimeo que llega al HTML se puede leer desde el
 *    código fuente de la página, y entonces «se abre en la semana 8» sería
 *    mentira. `montarFormacion` borra la dirección de los vídeos que todavía
 *    no le tocan, y la pantalla del reproductor vuelve a comprobarlo.
 *
 *  · EL CANDADO ES COMODIDAD, NO SEGURIDAD. Cierra el módulo para que no se
 *    le vengan doce semanas encima el primer día. Lo que de verdad impide que
 *    el vídeo se reenvíe por WhatsApp lo tiene que hacer Vimeo en su servidor
 *    (ver el aviso de `supabase/formacion.sql`), no nosotros aquí.
 *
 *  · UN MÓDULO SIN VÍDEOS NO EXISTE PARA ELLA. La coach escribe primero el
 *    índice y graba después; en el panel los ve todos, pero a una clienta no
 *    se le enseña «Procesos · 0 vídeos», que no es un adelanto sino una
 *    pantalla que parece rota.
 */

import { fuenteDeVideo, urlDeReproductor, type FuenteVideo } from "@/lib/onboarding";

export type ModuloFila = {
  id: string;
  title: string;
  description: string | null;
  position: number | null;
  unlock_week: number | null;
};

export type VideoFila = {
  id: string;
  section_id: string;
  title: string;
  description: string | null;
  url: string;
  minutes: number | null;
  position: number | null;
};

/** Un vídeo tal y como se le enseña a ella. */
export type VideoVista = {
  id: string;
  titulo: string;
  descripcion: string | null;
  minutos: number | null;
  visto: boolean;
  /** El vídeo, listo para incrustar. Null si su módulo todavía no se abre. */
  reproductor: string | null;
  /** Cuál es dentro de su módulo, empezando en 1. */
  numero: number;
};

export type ModuloVista = {
  id: string;
  titulo: string;
  descripcion: string | null;
  /** Qué número de módulo es, empezando en 1. */
  numero: number;
  videos: VideoVista[];
  vistos: number;
  minutos: number;
  /** Null = siempre abierto. */
  seAbreEnLaSemana: number | null;
  abierto: boolean;
};

export type Formacion = {
  modulos: ModuloVista[];
  /** Vídeos vistos y vídeos que ya puede ver. */
  vistos: number;
  total: number;
  pct: number;
};

export const MAX_TITULO = 120;
export const MAX_DESCRIPCION = 600;

/**
 * En qué semana del programa va, contando desde el alta.
 *
 * La primera semana es la 1, no la 0: «semana 0 de 12» no se lo dice nadie.
 * Sin fecha de alta devuelve 1, que es lo prudente: deja abierto solo lo que
 * está abierto desde el principio.
 */
export function semanaDeLaClienta(alta: string | null | undefined, hoy = new Date()): number {
  if (!alta) return 1;
  const d = new Date(alta);
  if (Number.isNaN(d.getTime())) return 1;
  const dias = Math.floor((hoy.getTime() - d.getTime()) / 86_400_000);
  if (dias < 0) return 1;
  return Math.floor(dias / 7) + 1;
}

/** El orden en que se enseñan: por `position`, y a igualdad, por antigüedad. */
function porPosicion<T extends { position: number | null }>(filas: T[]): T[] {
  return [...filas].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
}

/**
 * Lo que ve una clienta.
 *
 * `vistos` son los ids de los vídeos que ya tiene marcados. `semana` es la
 * suya: un módulo con `unlock_week` mayor sale cerrado y SIN enlaces.
 */
export function montarFormacion(datos: {
  modulos: ModuloFila[];
  videos: VideoFila[];
  vistos: Iterable<string>;
  semana: number;
}): Formacion {
  const yaVistos = new Set(datos.vistos);
  const porModulo = new Map<string, VideoFila[]>();
  for (const v of datos.videos) {
    const l = porModulo.get(v.section_id);
    if (l) l.push(v);
    else porModulo.set(v.section_id, [v]);
  }

  let vistos = 0;
  let total = 0;

  const todos = porPosicion(datos.modulos).map((s): Omit<ModuloVista, "numero"> => {
    const abierto = s.unlock_week === null || s.unlock_week === undefined || datos.semana >= s.unlock_week;
    const crudos = porPosicion(porModulo.get(s.id) ?? []);

    const videos = crudos.map((v, j): VideoVista => {
      const visto = yaVistos.has(v.id);
      if (abierto) {
        total += 1;
        if (visto) vistos += 1;
      }
      const fuente = fuenteDeVideo(v.url);
      return {
        id: v.id,
        titulo: v.title,
        descripcion: v.description,
        minutos: v.minutes ?? null,
        visto,
        // Sin enlace si no le toca: ver el comentario de arriba.
        reproductor: abierto && fuente ? urlDeReproductor(fuente) : null,
        numero: j + 1,
      };
    });

    return {
      id: s.id,
      titulo: s.title,
      descripcion: s.description,
      videos,
      vistos: videos.filter((v) => v.visto).length,
      minutos: videos.reduce((n, v) => n + (v.minutos ?? 0), 0),
      seAbreEnLaSemana: abierto ? null : s.unlock_week ?? null,
      abierto,
    };
  });

  /*
   * UN MÓDULO SIN VÍDEOS NO SE LE ENSEÑA A ELLA.
   *
   * La coach crea los módulos antes de tener los vídeos —primero el índice,
   * luego se van grabando— y en el panel los sigue viendo todos. Lo que no
   * tiene sentido es que a una clienta le aparezca «Procesos · 0 vídeos»
   * durante dos semanas: eso no es un adelanto, parece una pantalla rota.
   *
   * La numeración se hace DESPUÉS de quitarlos, para que lo que ella lee sea
   * 1, 2, 3 y no 1, 3, 6.
   */
  const modulos = todos
    .filter((m) => m.videos.length > 0)
    .map((m, i): ModuloVista => ({ ...m, numero: i + 1 }));

  return { modulos, vistos, total, pct: total > 0 ? Math.round((vistos / total) * 100) : 0 };
}

/**
 * Un vídeo concreto y el siguiente, para la pantalla del reproductor.
 *
 * Devuelve null si el vídeo no existe o si su módulo todavía no se abre: esa
 * es la segunda comprobación del candado, la que impide entrar por la
 * dirección directa aunque la lista no lo enseñe.
 */
export function videoParaVer(f: Formacion, id: string): {
  modulo: ModuloVista;
  video: VideoVista;
  siguiente: { id: string; titulo: string } | null;
} | null {
  for (const s of f.modulos) {
    const i = s.videos.findIndex((v) => v.id === id);
    if (i < 0) continue;
    if (!s.abierto) return null;
    const sig = s.videos[i + 1];
    return {
      modulo: s,
      video: s.videos[i],
      siguiente: sig ? { id: sig.id, titulo: sig.titulo } : null,
    };
  }
  return null;
}

/**
 * «4 vídeos · 18 min · 2 vistos», o lo que haya. Sin inventar lo que no sabe.
 *
 * No contempla el módulo sin vídeos porque aquí no llega: `montarFormacion` lo
 * deja fuera de lo que ella ve.
 */
export function resumenModulo(s: ModuloVista): string {
  const trozos = [`${s.videos.length} vídeo${s.videos.length === 1 ? "" : "s"}`];
  if (s.minutos > 0) trozos.push(`${s.minutos} min`);
  if (!s.abierto) {
    trozos.push(s.seAbreEnLaSemana ? `se abre en la semana ${s.seAbreEnLaSemana}` : "cerrado");
  } else if (s.vistos === s.videos.length) {
    trozos.push("completado");
  } else if (s.vistos > 0) {
    trozos.push(`${s.vistos} visto${s.vistos === 1 ? "" : "s"}`);
  } else {
    trozos.push("sin empezar");
  }
  return trozos.join(" · ");
}

/**
 * Comprueba un enlace antes de guardarlo.
 *
 * Se guarda el enlace tal cual lo pega ella, no la dirección del reproductor:
 * así se puede volver a abrir el vídeo en Vimeo desde el panel. Lo que se
 * comprueba es que de ese enlace salga un vídeo reconocible.
 */
export function enlaceDeVideo(valor: unknown): { url: string; fuente: FuenteVideo } | null {
  if (typeof valor !== "string") return null;
  const url = valor.trim();
  if (!url) return null;
  const fuente = fuenteDeVideo(url);
  return fuente ? { url, fuente } : null;
}

/** Texto obligatorio, recortado. Null si viene vacío. */
export function textoObligatorio(v: unknown, max = MAX_TITULO): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, max);
  return s || null;
}

/** Texto opcional, recortado. Null si viene vacío: así no se guardan cadenas vacíos. */
export function textoOpcional(v: unknown, max = MAX_DESCRIPCION): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, max);
  return s || null;
}

/**
 * Un número de semana para abrir un módulo, o null.
 *
 * Fuera de 2..52 se descarta: la semana 1 es «siempre abierto» y se guarda
 * como null, y por encima de un año no es un candado, es un olvido.
 */
export function semanaDeApertura(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 2 || n > 52) return null;
  return n;
}

/** Minutos de un vídeo, o null. Tope en 600: un vídeo de diez horas es un error de tecleo. */
export function minutosDeVideo(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 600) return null;
  return n;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const esId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
