/**
 * La formación: los vídeos del programa, ordenados por secciones.
 *
 * Aquí está la lógica y nada más —ni base de datos ni pantallas— para poder
 * probarla sola. Las pantallas le pasan lo que han leído y esto decide qué ve
 * cada clienta.
 *
 * DOS COSAS QUE NO SON DECORATIVAS:
 *
 *  · UNA SECCIÓN CERRADA NO MANDA SUS ENLACES AL NAVEGADOR. No basta con no
 *    dibujarla: un enlace de Vimeo que llega al HTML se puede leer desde el
 *    código fuente de la página, y entonces «se abre en la semana 8» sería
 *    mentira. `montarFormacion` borra la dirección de los vídeos que todavía
 *    no le tocan, y la pantalla del reproductor vuelve a comprobarlo.
 *
 *  · EL CANDADO ES COMODIDAD, NO SEGURIDAD. Cierra la sección para que no se
 *    le vengan doce semanas encima el primer día. Lo que de verdad impide que
 *    el vídeo se reenvíe por WhatsApp lo tiene que hacer Vimeo en su servidor
 *    (ver el aviso de `supabase/formacion.sql`), no nosotros aquí.
 */

import { fuenteDeVideo, urlDeReproductor, type FuenteVideo } from "@/lib/onboarding";

export type SeccionFila = {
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
  /** El vídeo, listo para incrustar. Null si su sección todavía no se abre. */
  reproductor: string | null;
  /** Cuál es dentro de su sección, empezando en 1. */
  numero: number;
};

export type SeccionVista = {
  id: string;
  titulo: string;
  descripcion: string | null;
  /** Qué número de sección es, empezando en 1. */
  numero: number;
  videos: VideoVista[];
  vistos: number;
  minutos: number;
  /** Null = siempre abierta. */
  seAbreEnLaSemana: number | null;
  abierta: boolean;
};

export type Formacion = {
  secciones: SeccionVista[];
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
 * suya: una sección con `unlock_week` mayor sale cerrada y SIN enlaces.
 */
export function montarFormacion(datos: {
  secciones: SeccionFila[];
  videos: VideoFila[];
  vistos: Iterable<string>;
  semana: number;
}): Formacion {
  const yaVistos = new Set(datos.vistos);
  const porSeccion = new Map<string, VideoFila[]>();
  for (const v of datos.videos) {
    const l = porSeccion.get(v.section_id);
    if (l) l.push(v);
    else porSeccion.set(v.section_id, [v]);
  }

  let vistos = 0;
  let total = 0;

  const secciones = porPosicion(datos.secciones).map((s, i): SeccionVista => {
    const abierta = s.unlock_week === null || s.unlock_week === undefined || datos.semana >= s.unlock_week;
    const crudos = porPosicion(porSeccion.get(s.id) ?? []);

    const videos = crudos.map((v, j): VideoVista => {
      const visto = yaVistos.has(v.id);
      if (abierta) {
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
        reproductor: abierta && fuente ? urlDeReproductor(fuente) : null,
        numero: j + 1,
      };
    });

    return {
      id: s.id,
      titulo: s.title,
      descripcion: s.description,
      numero: i + 1,
      videos,
      vistos: videos.filter((v) => v.visto).length,
      minutos: videos.reduce((n, v) => n + (v.minutos ?? 0), 0),
      seAbreEnLaSemana: abierta ? null : s.unlock_week ?? null,
      abierta,
    };
  });

  return { secciones, vistos, total, pct: total > 0 ? Math.round((vistos / total) * 100) : 0 };
}

/**
 * Un vídeo concreto y el siguiente, para la pantalla del reproductor.
 *
 * Devuelve null si el vídeo no existe o si su sección todavía no se abre: esa
 * es la segunda comprobación del candado, la que impide entrar por la
 * dirección directa aunque la lista no lo enseñe.
 */
export function videoParaVer(f: Formacion, id: string): {
  seccion: SeccionVista;
  video: VideoVista;
  siguiente: { id: string; titulo: string } | null;
} | null {
  for (const s of f.secciones) {
    const i = s.videos.findIndex((v) => v.id === id);
    if (i < 0) continue;
    if (!s.abierta) return null;
    const sig = s.videos[i + 1];
    return {
      seccion: s,
      video: s.videos[i],
      siguiente: sig ? { id: sig.id, titulo: sig.titulo } : null,
    };
  }
  return null;
}

/** «4 vídeos · 18 min», o lo que haya. Sin inventar lo que no se sabe. */
export function resumenSeccion(s: SeccionVista): string {
  const trozos = [`${s.videos.length} vídeo${s.videos.length === 1 ? "" : "s"}`];
  if (s.minutos > 0) trozos.push(`${s.minutos} min`);
  if (!s.abierta) {
    trozos.push(s.seAbreEnLaSemana ? `se abre en la semana ${s.seAbreEnLaSemana}` : "cerrada");
  } else if (s.videos.length === 0) {
    trozos.push("todavía vacía");
  } else if (s.vistos === s.videos.length) {
    trozos.push("completada");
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

/** Texto opcional, recortado. Null si viene vacío: así no se guardan cadenas vacías. */
export function textoOpcional(v: unknown, max = MAX_DESCRIPCION): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().slice(0, max);
  return s || null;
}

/**
 * Un número de semana para abrir una sección, o null.
 *
 * Fuera de 2..52 se descarta: la semana 1 es «siempre abierta» y se guarda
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
