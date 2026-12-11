/**
 * Descarga el expediente de una clienta, o de todas, para hacer las pautas.
 *
 * `?email=` una sola; sin `email`, todas las que tengan ficha.
 * `?formato=texto` lo devuelve legible en vez de en JSON, y `?formato=pdf`
 * para leerlo o imprimirlo.
 *
 * Lo pide el navegador de la coach con su sesión: no hay clave de API ni
 * acceso desde fuera. Es a propósito —ver el comentario de abajo— y es la
 * diferencia entre un fichero que ella descarga cuando quiere y un extremo
 * abierto a internet con datos de salud detrás.
 */

import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/members";
import { puedeGestionarClientas } from "@/lib/equipo";
import { normalizeEmail, isValidEmail } from "@/lib/email";
import { sbSelect, isMissingTable } from "@/lib/supabase";
import { logActivity } from "@/lib/activity";
import { expedienteDe, expedienteEnTexto, type EntradaExport } from "@/lib/exportar-clienta";
import { pdfExpedientes } from "@/lib/pdf-expedientes";
import type { Questionnaire } from "@/lib/profile";
import type { ContractSignature, ContractTemplate } from "@/lib/contract";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Con cuarenta clientas son cinco consultas y armar el fichero. Sobra, pero el
// tope por defecto de 10 s se queda corto en cuanto crezca la lista. El PDF
// además compone setenta y cuatro páginas, que es lo más lento de los tres.
export const maxDuration = 120;

type Prof = {
  email: string;
  display_name: string | null;
  created_at: string | null;
  questionnaire: Questionnaire | null;
};
/**
 * Lo que se le pregunta en cada revisión. Son todas las columnas de
 * `check_ins` que dicen algo de cómo le va: antes solo viajaba el peso, y con
 * el peso a secas no se distingue a quien recompone de quien está parada.
 */
type CheckIn = {
  member_email: string;
  created_at: string;
  weight: number | null;
  waist: number | null;
  hips: number | null;
  cumplimiento: number | null;
  pasos_media: number | null;
  agua_media: number | null;
  dias_entreno: number | null;
  comidas_fuera: number | null;
};
type Plan = { member_email: string; title: string | null; kcal: number | null; protein_g: number | null; created_at: string };

/** Agrupa filas por email, conservando el orden en que vienen. */
function porEmail<T extends { member_email: string }>(filas: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const f of filas) {
    const k = f.member_email.toLowerCase();
    const l = m.get(k);
    if (l) l.push(f);
    else m.set(k, [f]);
  }
  return m;
}

export async function GET(req: NextRequest) {
  const me = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!me || !(await puedeGestionarClientas(me))) {
    return NextResponse.json({ error: "No autorizado." }, { status: 403 });
  }

  const pedido = req.nextUrl.searchParams.get("email");
  const soloUna = pedido ? normalizeEmail(pedido) : "";
  if (pedido && !isValidEmail(soloUna)) {
    return NextResponse.json({ error: "Email no válido." }, { status: 400 });
  }
  const formato = req.nextUrl.searchParams.get("formato");
  const comoTexto = formato === "texto";
  const comoPdf = formato === "pdf";

  const filtro = soloUna ? `&email=eq.${encodeURIComponent(soloUna)}` : "";
  const filtroMiembro = soloUna ? `&member_email=eq.${encodeURIComponent(soloUna)}` : "";

  const perfiles = await sbSelect<Prof>(
    "profiles",
    `select=email,display_name,created_at,questionnaire&order=email.asc${filtro}`,
  ).catch((e) => {
    console.error("[exportar] profiles", e);
    return null;
  });
  if (!perfiles) {
    return NextResponse.json({ error: "No se han podido leer las fichas." }, { status: 502 });
  }
  if (perfiles.length === 0) {
    return NextResponse.json({ error: "No hay ninguna clienta con ese email." }, { status: 404 });
  }

  // Cada una por su cuenta: que falte una tabla no puede dejar sin exportar lo
  // demás, pero sí tiene que notarse en el fichero.
  const noDisponible: string[] = [];
  const caer = <T>(que: string) => (e: unknown): T[] => {
    if (!isMissingTable(e)) console.error(`[exportar] ${que}`, e);
    noDisponible.push(que);
    return [];
  };

  const [plantillas, firmas, checkins, planes] = await Promise.all([
    sbSelect<ContractTemplate>("contract_templates", "select=id,kind").catch(caer<ContractTemplate>("plantillas de contrato")),
    sbSelect<ContractSignature>(
      "contract_signatures",
      `select=member_email,template_id,field_values,signed_at&order=signed_at.desc${filtroMiembro}`,
    ).catch(caer<ContractSignature>("anexos firmados")),
    sbSelect<CheckIn>(
      "check_ins",
      "select=member_email,created_at,weight,waist,hips,cumplimiento,pasos_media,agua_media,"
      + `dias_entreno,comidas_fuera&order=created_at.asc${filtroMiembro}`,
    ).catch(caer<CheckIn>("revisiones")),
    sbSelect<Plan>(
      "plans",
      `select=member_email,title,kcal,protein_g,created_at&type=eq.nutricion&order=created_at.desc${filtroMiembro}`,
    ).catch(caer<Plan>("planes")),
  ]);

  const esAnexo = new Set(plantillas.filter((t) => t.kind === "anexo_salud").map((t) => t.id));
  const firmasPor = porEmail(firmas);
  const checkinsPor = porEmail(checkins);
  const planesPor = porEmail(planes);

  const expedientes = perfiles.map((p) => {
    const k = p.email.toLowerCase();
    const anexo = (firmasPor.get(k) ?? []).find((f) => f.template_id && esAnexo.has(f.template_id));
    const entrada: EntradaExport = {
      email: p.email,
      display_name: p.display_name,
      created_at: p.created_at,
      questionnaire: p.questionnaire,
      anexo: anexo ? { field_values: anexo.field_values, signed_at: anexo.signed_at } : null,
      checkins: checkinsPor.get(k) ?? [],
      planes: planesPor.get(k) ?? [],
    };
    return expedienteDe(entrada);
  });

  // Queda constancia de quién se llevó datos de salud y de cuántas clientas.
  logActivity(me, "expedientes_exportados", `${expedientes.length}`).catch(() => {});

  const hoy = new Date().toISOString().slice(0, 10);
  const nombre = soloUna ? soloUna.split("@")[0] : "todas";

  if (comoPdf) {
    let bytes: Uint8Array;
    try {
      bytes = await pdfExpedientes({
        expedientes,
        fecha: new Date(),
        descargadoPor: me,
        noDisponible,
      });
    } catch (e) {
      // Un PDF a medias no se manda: con datos de salud, media ficha se lee
      // como la ficha entera y lo que falta no se ve.
      console.error("[exportar] pdf", e);
      return NextResponse.json({ error: "No se ha podido montar el PDF." }, { status: 500 });
    }
    return new NextResponse(Buffer.from(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="fitconaurena-${nombre}-${hoy}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (comoTexto) {
    const cuerpo = [
      aviso(expedientes.length, noDisponible),
      ...expedientes.map(expedienteEnTexto),
    ].join("\n\n---\n\n");
    return new NextResponse(cuerpo, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="fitconaurena-${nombre}-${hoy}.md"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const json = {
    generado: new Date().toISOString(),
    aviso:
      "Datos de salud (art. 9 RGPD). El consentimiento firmado por cada clienta cubre "
      + "la elaboración y el seguimiento de su programa: no uses este fichero para otra cosa, "
      + "ni lo subas a ningún sitio que no controles.",
    clientas: expedientes.length,
    ...(noDisponible.length > 0 ? { incompleto_falta: noDisponible } : {}),
    expedientes,
  };
  return new NextResponse(JSON.stringify(json, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="fitconaurena-${nombre}-${hoy}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

function aviso(cuantas: number, falta: string[]): string {
  const l = [
    `# Expedientes de Fit con Aurena — ${cuantas} clienta${cuantas === 1 ? "" : "s"}`,
    "",
    "Datos de salud (art. 9 RGPD). El consentimiento que firmó cada clienta cubre la",
    "elaboración y el seguimiento de su programa: no uses este fichero para otra cosa,",
    "ni lo subas a ningún sitio que no controles.",
  ];
  if (falta.length > 0) {
    l.push("", `**Fichero incompleto**: no se ha podido leer ${falta.join(", ")}.`);
  }
  return l.join("\n");
}
