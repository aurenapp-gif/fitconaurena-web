/**
 * Lee la formación de la base de datos y la deja montada para una clienta.
 *
 * Vive aparte de `lib/formacion.ts` a propósito: ahí está la lógica, que se
 * puede probar sola, y aquí las consultas, que necesitan la clave del
 * servidor. La pantalla del listado y la del reproductor leen lo mismo, y la
 * segunda vuelve a comprobar el candado con estos mismos datos.
 */

import { sbSelect, isMissingTable } from "@/lib/supabase";
import {
  montarFormacion, semanaDeLaClienta, type Formacion, type SeccionFila, type VideoFila,
} from "@/lib/formacion";

export type FormacionCargada = Formacion & {
  /** Null si las tablas todavía no existen: la pantalla lo explica en vez de romperse. */
  faltanTablas: boolean;
  semana: number;
};

const VACIA = { secciones: [], vistos: 0, total: 0, pct: 0 };

export async function cargarFormacion(email: string): Promise<FormacionCargada> {
  let faltanTablas = false;
  const caer = <T>(que: string) => (e: unknown): T[] => {
    if (isMissingTable(e)) faltanTablas = true;
    else console.error(`[formacion] ${que}`, e);
    return [];
  };

  const [secciones, videos, vistas, perfiles] = await Promise.all([
    sbSelect<SeccionFila>(
      "training_sections",
      "select=id,title,description,position,unlock_week&order=position.asc",
    ).catch(caer<SeccionFila>("secciones")),
    sbSelect<VideoFila>(
      "training_videos",
      "select=id,section_id,title,description,url,minutes,position&order=position.asc",
    ).catch(caer<VideoFila>("vídeos")),
    sbSelect<{ video_id: string }>(
      "training_views",
      `select=video_id&member_email=eq.${encodeURIComponent(email)}`,
    ).catch(caer<{ video_id: string }>("vistas")),
    sbSelect<{ created_at: string | null }>(
      "profiles",
      `select=created_at&email=eq.${encodeURIComponent(email)}&limit=1`,
    ).catch(caer<{ created_at: string | null }>("alta")),
  ]);

  const semana = semanaDeLaClienta(perfiles[0]?.created_at ?? null);
  if (faltanTablas) return { ...VACIA, faltanTablas: true, semana };

  const f = montarFormacion({
    secciones,
    videos,
    vistos: vistas.map((v) => v.video_id),
    semana,
  });
  return { ...f, faltanTablas: false, semana };
}

/**
 * Lo mismo para el panel: todas las secciones y vídeos, sin candado.
 *
 * La coach ve la formación entera porque es la suya; el candado es para que a
 * una clienta no se le vengan doce semanas encima el primer día.
 */
export async function cargarFormacionCompleta(): Promise<{
  secciones: SeccionFila[];
  videos: VideoFila[];
  faltanTablas: boolean;
}> {
  let faltanTablas = false;
  const caer = <T>(que: string) => (e: unknown): T[] => {
    if (isMissingTable(e)) faltanTablas = true;
    else console.error(`[formacion] ${que}`, e);
    return [];
  };

  const [secciones, videos] = await Promise.all([
    sbSelect<SeccionFila>(
      "training_sections",
      "select=id,title,description,position,unlock_week&order=position.asc",
    ).catch(caer<SeccionFila>("secciones")),
    sbSelect<VideoFila>(
      "training_videos",
      "select=id,section_id,title,description,url,minutes,position&order=position.asc",
    ).catch(caer<VideoFila>("vídeos")),
  ]);

  return { secciones, videos, faltanTablas };
}
