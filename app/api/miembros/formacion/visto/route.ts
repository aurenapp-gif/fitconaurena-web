/**
 * Marca (o desmarca) un vídeo de formación como visto.
 *
 * Usa `verifySession`, la sesión REAL, no `requireMember`: si usara la de
 * «ver la app como ella», lo que pulsara la coach mirando se le apuntaría a la
 * clienta. Mirando no se guarda nada —el middleware corta cualquier POST
 * mientras esa vista está puesta— y esto es la segunda cerradura.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/members";
import { sbInsertIgnore, sbDelete, isMissingTable } from "@/lib/supabase";
import { esId } from "@/lib/formacion";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const me = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!me) return NextResponse.json({ error: "No autorizado." }, { status: 403 });

  let data: { video_id?: unknown; visto?: unknown };
  try { data = await req.json(); } catch { return NextResponse.json({ error: "Datos inválidos." }, { status: 400 }); }
  if (!esId(data.video_id)) return NextResponse.json({ error: "Vídeo no válido." }, { status: 400 });

  // Por omisión, marcar. Solo se desmarca pidiéndolo expresamente.
  const marcar = data.visto !== false;

  try {
    if (marcar) {
      await sbInsertIgnore("training_views", { member_email: me, video_id: data.video_id });
    } else {
      await sbDelete("training_views", `member_email=eq.${encodeURIComponent(me)}&video_id=eq.${data.video_id}`);
    }
  } catch (err) {
    console.error("[formacion] visto", err);
    if (isMissingTable(err)) {
      return NextResponse.json(
        { error: "Falta crear las tablas de la formación en la base de datos.", setup: true },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: "No se pudo guardar." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, visto: marcar });
}
