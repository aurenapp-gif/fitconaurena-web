/**
 * Los módulos y los vídeos de la formación: crear, cambiar, mover y borrar.
 *
 * Solo el equipo que trabaja con las clientas. Una clienta no escribe aquí: su
 * única escritura en toda la formación es marcar un vídeo como visto, y eso va
 * por su propia ruta.
 *
 * Aquí NO se sube ningún archivo. El vídeo vive en Vimeo y lo que se guarda es
 * su enlace: ver el aviso de `supabase/formacion.sql` sobre lo que hace falta
 * configurar EN VIMEO para que un vídeo no se pueda reenviar por WhatsApp.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/members";
import { puedeGestionarClientas } from "@/lib/equipo";
import { sbInsert, sbUpdate, sbDelete, sbSelect, isMissingTable } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import {
  esId, enlaceDeVideo, minutosDeVideo, semanaDeApertura, textoObligatorio, textoOpcional,
} from "@/lib/formacion";
import { leerAjuste, guardarAjuste } from "@/lib/ajustes";
import { AJUSTE_MODULO_ONBOARDING } from "@/lib/onboarding-datos";
import { ONBOARDING, fuenteDeVideo } from "@/lib/onboarding";

/** Mismo vídeo aunque el enlace se haya copiado distinto. */
const claveDeVideo = (url: string) => {
  const f = fuenteDeVideo(url);
  return f ? `${f.plataforma}:${f.id}` : null;
};

/**
 * Pasa el onboarding al panel: usa el módulo llamado «Onboarding» si ya
 * existe (o lo crea), le añade los vídeos de la lista de respaldo que le
 * falten y lo marca como el onboarding.
 */
async function importarOnboarding(me: string): Promise<string> {
  const modulos = await sbSelect<{ id: string; title: string }>("training_sections", "select=id,title");
  const normal = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  let id = modulos.find((m) => normal(m.title) === "onboarding")?.id ?? null;
  if (!id) {
    const fila = await sbInsert<{ id: string }>("training_sections", {
      title: "Onboarding",
      description: "Los primeros vídeos: cómo funciona todo y por dónde empezar.",
      unlock_week: null,
      position: 0,
      created_by: me,
    });
    id = fila.id;
  }
  const yaEstan = new Set(
    (await sbSelect<{ url: string }>("training_videos", `select=url&section_id=eq.${id}`))
      .map((v) => claveDeVideo(v.url)).filter(Boolean),
  );
  let pos = (await siguientePosicion("training_videos", `&section_id=eq.${id}`)) - 1;
  for (const v of ONBOARDING) {
    const k = claveDeVideo(v.url);
    if (!k || yaEstan.has(k)) continue;
    await sbInsert("training_videos", {
      section_id: id, title: v.titulo, description: v.descripcion || null, url: v.url,
      position: pos++, created_by: me,
    });
  }
  await guardarAjuste(AJUSTE_MODULO_ONBOARDING, id, me);
  return id;
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const faltaLaTabla = () =>
  NextResponse.json(
    { error: "Falta crear las tablas de la formación en la base de datos.", setup: true },
    { status: 503 },
  );

/** Quién llama, o la respuesta con la que se le despide. */
async function quien(req: NextRequest): Promise<{ me: string } | { no: NextResponse }> {
  const me = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!me || !(await puedeGestionarClientas(me))) {
    return { no: NextResponse.json({ error: "No autorizado." }, { status: 403 }) };
  }
  return { me };
}

/** La posición siguiente dentro de una lista, para que lo nuevo caiga al final. */
async function siguientePosicion(tabla: string, filtro = ""): Promise<number> {
  const filas = await sbSelect<{ position: number | null }>(
    tabla,
    `select=position&order=position.desc&limit=1${filtro}`,
  );
  return (filas[0]?.position ?? 0) + 1;
}

/** Crea un módulo (`{ modulo: {...} }`) o un vídeo (`{ video: {...} }`). */
export async function POST(req: NextRequest) {
  const q = await quien(req);
  if ("no" in q) return q.no;

  let data: { modulo?: Record<string, unknown>; video?: Record<string, unknown>; importarOnboarding?: boolean };
  try { data = await req.json(); } catch { return NextResponse.json({ error: "Datos inválidos." }, { status: 400 }); }

  try {
    if (data.importarOnboarding) {
      const id = await importarOnboarding(q.me);
      logActivity(q.me, "formacion_editada", "onboarding pasado al panel").catch(() => {});
      return NextResponse.json({ ok: true, id });
    }

    if (data.modulo) {
      const title = textoObligatorio(data.modulo.title);
      if (!title) return NextResponse.json({ error: "Ponle un título al módulo." }, { status: 400 });
      const fila = await sbInsert<{ id: string }>("training_sections", {
        title,
        description: textoOpcional(data.modulo.description),
        unlock_week: semanaDeApertura(data.modulo.unlock_week),
        position: await siguientePosicion("training_sections"),
        created_by: q.me,
      });
      logActivity(q.me, "formacion_editada", `módulo: ${title}`).catch(() => {});
      return NextResponse.json({ ok: true, id: fila?.id ?? null });
    }

    if (data.video) {
      if (!esId(data.video.section_id)) return NextResponse.json({ error: "Elige el módulo." }, { status: 400 });
      const title = textoObligatorio(data.video.title);
      if (!title) return NextResponse.json({ error: "Ponle un título al vídeo." }, { status: 400 });
      const enlace = enlaceDeVideo(data.video.url);
      if (!enlace) {
        return NextResponse.json(
          { error: "Pega el enlace completo del vídeo de Vimeo (vimeo.com/123456789/ab12cd34)." },
          { status: 400 },
        );
      }
      const fila = await sbInsert<{ id: string }>("training_videos", {
        section_id: data.video.section_id,
        title,
        description: textoOpcional(data.video.description),
        url: enlace.url,
        minutes: minutosDeVideo(data.video.minutes),
        position: await siguientePosicion("training_videos", `&section_id=eq.${data.video.section_id}`),
        created_by: q.me,
      });
      logActivity(q.me, "formacion_editada", `vídeo: ${title}`).catch(() => {});
      return NextResponse.json({ ok: true, id: fila?.id ?? null });
    }
  } catch (err) {
    console.error("[formacion] crear", err);
    if (isMissingTable(err)) return faltaLaTabla();
    return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  }

  return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
}

/**
 * Cambia un módulo o un vídeo, o lo mueve de sitio.
 *
 * Solo se escriben los campos que vienen: un formulario que no enseña la
 * semana de apertura no debe borrarla sin querer.
 */
export async function PATCH(req: NextRequest) {
  const q = await quien(req);
  if ("no" in q) return q.no;

  let data: { modulo?: Record<string, unknown>; video?: Record<string, unknown>; onboarding?: { id?: unknown } };
  try { data = await req.json(); } catch { return NextResponse.json({ error: "Datos inválidos." }, { status: 400 }); }

  // Qué módulo hace de onboarding (o ninguno: vuelve la lista de respaldo).
  if (data.onboarding) {
    const id = data.onboarding.id;
    if (id !== null && !esId(id)) return NextResponse.json({ error: "Módulo no válido." }, { status: 400 });
    try {
      await guardarAjuste(AJUSTE_MODULO_ONBOARDING, (id as string | null) ?? null, q.me);
    } catch (err) {
      console.error("[formacion] onboarding", err);
      if (isMissingTable(err)) return NextResponse.json({ error: "Falta crear la tabla app_settings (supabase/ajustes.sql)." }, { status: 400 });
      return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
    }
    logActivity(q.me, "formacion_editada", id ? `onboarding: módulo ${id}` : "onboarding: sin módulo").catch(() => {});
    return NextResponse.json({ ok: true });
  }

  const cambio = data.modulo ?? data.video;
  const esModulo = Boolean(data.modulo);
  if (!cambio || !esId(cambio.id)) return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if ("title" in cambio) {
    const title = textoObligatorio(cambio.title);
    if (!title) return NextResponse.json({ error: "El título no puede quedarse vacío." }, { status: 400 });
    patch.title = title;
  }
  if ("description" in cambio) patch.description = textoOpcional(cambio.description);
  if ("position" in cambio) {
    const n = Number(cambio.position);
    if (!Number.isInteger(n) || n < 0 || n > 999) return NextResponse.json({ error: "Posición no válida." }, { status: 400 });
    patch.position = n;
  }

  if (esModulo) {
    if ("unlock_week" in cambio) patch.unlock_week = semanaDeApertura(cambio.unlock_week);
  } else {
    if ("minutes" in cambio) patch.minutes = minutosDeVideo(cambio.minutes);
    if ("url" in cambio) {
      const enlace = enlaceDeVideo(cambio.url);
      if (!enlace) return NextResponse.json({ error: "Ese enlace no es un vídeo de Vimeo." }, { status: 400 });
      patch.url = enlace.url;
    }
    if ("section_id" in cambio) {
      if (!esId(cambio.section_id)) return NextResponse.json({ error: "Módulo no válida." }, { status: 400 });
      patch.section_id = cambio.section_id;
    }
  }

  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "No hay nada que cambiar." }, { status: 400 });

  try {
    await sbUpdate(esModulo ? "training_sections" : "training_videos", `id=eq.${cambio.id}`, patch);
  } catch (err) {
    console.error("[formacion] cambiar", err);
    if (isMissingTable(err)) return faltaLaTabla();
    return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  }

  logActivity(q.me, "formacion_editada", `${esModulo ? "módulo" : "vídeo"} ${cambio.id}`).catch(() => {});
  return NextResponse.json({ ok: true });
}

/**
 * Borra un módulo (`?modulo=`) o un vídeo (`?video=`).
 *
 * Borrar un módulo se lleva sus vídeos por delante —lo dice el `on delete
 * cascade` de la tabla— así que la pantalla avisa de cuántos antes de pedirlo.
 */
export async function DELETE(req: NextRequest) {
  const q = await quien(req);
  if ("no" in q) return q.no;

  const p = new URL(req.url).searchParams;
  const modulo = p.get("modulo");
  const video = p.get("video");

  try {
    if (esId(modulo)) {
      await sbDelete("training_sections", `id=eq.${modulo}`);
      // Si era el onboarding, se vuelve a la lista de respaldo en vez de dejarla sin nada.
      if ((await leerAjuste(AJUSTE_MODULO_ONBOARDING)) === modulo) {
        await guardarAjuste(AJUSTE_MODULO_ONBOARDING, null, q.me).catch(() => {});
      }
      logActivity(q.me, "formacion_editada", `borrado módulo ${modulo}`).catch(() => {});
      return NextResponse.json({ ok: true });
    }
    if (esId(video)) {
      await sbDelete("training_videos", `id=eq.${video}`);
      logActivity(q.me, "formacion_editada", `borrado vídeo ${video}`).catch(() => {});
      return NextResponse.json({ ok: true });
    }
  } catch (err) {
    console.error("[formacion] borrar", err);
    if (isMissingTable(err)) return faltaLaTabla();
    return NextResponse.json({ error: "No se pudo borrar." }, { status: 500 });
  }

  return NextResponse.json({ error: "Datos inválidos." }, { status: 400 });
}
