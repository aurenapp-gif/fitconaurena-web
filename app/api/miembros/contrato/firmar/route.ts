import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession, isAdmin, adminEmails } from "@/lib/members";
import { isAccessRevoked } from "@/lib/guard";
import { sbSelect, sbInsert, sbUpload, sbDownload, sbUpdate, sbUpsert, anonPath } from "@/lib/supabase";
import {
  CONTRACT_BUCKET,
  DIAS_DESISTIMIENTO,
  OPCION_DIFERIDO,
  OPCION_INMEDIATO,
  PAGO_CUOTAS,
  fieldsFor,
  validateFields,
  type ContractTemplate,
  type ContractAssignment,
} from "@/lib/contract";
import { buildSignedContractPdf } from "@/lib/pdf";
import { sendContractSignedNotice } from "@/lib/mailer";
import { avisosPorEmail } from "@/lib/ajustes";
import { sendPushToEmails } from "@/lib/push";
import { waitUntil } from "@vercel/functions";
import { bienvenidaSiProcede } from "@/lib/bienvenida";
import { apuntarVentaDeContrato } from "@/lib/ventas-auto";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Firma una asignación concreta de contrato. Recibe:
 *   - assignmentId (o templateId directo, para compatibilidad)
 *   - signerName
 *   - signature (data:image/png;base64,...)
 *   - fieldValues (objeto con los campos del formulario)
 *
 * Guarda la firma con IP + user-agent + hora, marca la asignación como firmada
 * y genera un PDF que incluye los campos rellenados y la firma manuscrita.
 */
export async function POST(req: NextRequest) {
  const me = verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!me) return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  if (isAdmin(me)) return NextResponse.json({ error: "La coach no firma el contrato." }, { status: 400 });
  if (await isAccessRevoked(me)) return NextResponse.json({ error: "Tu acceso ya no está activo." }, { status: 403 });

  let body: { assignmentId?: string; templateId?: string; signerName?: string; signature?: string; fieldValues?: Record<string, unknown> };
  try { body = await req.json(); } catch { return NextResponse.json({ error: "Datos inválidos." }, { status: 400 }); }

  const signerName = (body.signerName ?? "").trim().slice(0, 120);
  if (signerName.length < 3) return NextResponse.json({ error: "Escribe tu nombre completo." }, { status: 400 });

  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(body.signature ?? "");
  if (!match) return NextResponse.json({ error: "Falta tu firma. Dibújala en el recuadro." }, { status: 400 });
  const sigBytes = Buffer.from(match[1], "base64");
  if (sigBytes.length < 200 || sigBytes.length > 600 * 1024)
    return NextResponse.json({ error: "La firma no es válida. Inténtalo de nuevo." }, { status: 400 });

  // Resolver asignación + plantilla. Se admiten dos rutas:
  //  a) assignmentId → consulta directa (ruta principal desde /miembros/contrato)
  //  b) templateId sin asignación previa → solo si esa plantilla está activa y
  //     asignada realmente a esta clienta (fallback defensivo).
  let assignment: ContractAssignment | undefined;
  let tpl: ContractTemplate | undefined;
  try {
    if (body.assignmentId) {
      const rows = await sbSelect<ContractAssignment>(
        "contract_assignments",
        `select=*&id=eq.${encodeURIComponent(body.assignmentId)}&member_email=eq.${encodeURIComponent(me)}&limit=1`
      );
      assignment = rows[0];
    }
    if (!assignment && body.templateId) {
      const rows = await sbSelect<ContractAssignment>(
        "contract_assignments",
        `select=*&template_id=eq.${encodeURIComponent(body.templateId)}&member_email=eq.${encodeURIComponent(me)}&limit=1`
      );
      assignment = rows[0];
    }
    if (!assignment) return NextResponse.json({ error: "No tienes ese contrato asignado." }, { status: 404 });
    if (assignment.status === "firmado") return NextResponse.json({ error: "Ya has firmado este contrato." }, { status: 409 });

    const tplRows = await sbSelect<ContractTemplate>(
      "contract_templates",
      `select=*&id=eq.${encodeURIComponent(assignment.template_id)}&limit=1`
    );
    tpl = tplRows[0];
    if (!tpl) return NextResponse.json({ error: "La plantilla del contrato ya no existe." }, { status: 409 });
  } catch (e) {
    console.error("[contrato/firmar] resolve", e);
    return NextResponse.json({ error: "No se pudo cargar el contrato." }, { status: 500 });
  }

  // Validar campos según el tipo (contrato / anexo_salud).
  const enviados = (body.fieldValues && typeof body.fieldValues === "object") ? body.fieldValues : {};
  const err = validateFields(tpl.kind, enviados);
  if (err) return NextResponse.json({ error: err }, { status: 400 });

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "—";
  const userAgent = (req.headers.get("user-agent") ?? "—").slice(0, 300);
  const signedAt = new Date();

  // ANEXO II-A. La elección solo existe en el contrato, no en el anexo de salud.
  //
  // FAIL-CLOSED: si el contrato no trae elección válida, se difiere. Dar acceso
  // sin petición expresa de inicio inmediato es entregar contenido digital sin
  // que se haya pedido, y entonces se le debe el 100 % del importe. Ante la
  // duda, esperar cuesta catorce días; equivocarse cuesta el contrato entero.
  const esContrato = tpl.kind !== "anexo_salud";
  const inmediato = esContrato && enviados.reconoce_perdida === true;
  const serviceStart = new Date(signedAt);
  if (esContrato && !inmediato) serviceStart.setDate(serviceStart.getDate() + DIAS_DESISTIMIENTO);
  const soloDia = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(d);

  /*
   * LO QUE NO RELLENA ELLA, Y AQUÍ SE LE AÑADE.
   *
   * La clienta firma lo que es suyo: quién es, en qué condición contrata, la
   * petición expresa de empezar hoy y qué autoriza de su imagen. El resto ya
   * estaba pactado antes de que ella abriera el contrato:
   *
   *  - la FORMA DE PAGO la eligió la coach al darla de alta, a la vez que el
   *    contrato. Si no eligió ninguna, el documento saldrá sin la casilla
   *    marcada y el bloqueo de más abajo impedirá que se firme.
   *  - el DÍA DE CARGO es el día del mes en que se le dio de alta, que es
   *    cuando arranca el primer pago. Solo se escribe si cobramos nosotros: con
   *    Sequra las fechas las pone Sequra.
   *  - el INICIO es hoy, siempre. No hay nada que elegir; lo que hay es una
   *    petición expresa que ella confirma, y es lo que marca la casilla.
   *
   * Van todos a `field_values`, así que el contrato firmado y el certificado
   * dicen lo mismo y ninguno depende de lo que llegue del navegador.
   */
  const diaDelAlta = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", day: "numeric" })
      .format(new Date(assignment.assigned_at)),
  );
  const formaPago = esContrato ? (assignment.forma_pago ?? "") : "";
  const values = esContrato
    ? {
        ...enviados,
        inicio_servicio: inmediato ? OPCION_INMEDIATO : OPCION_DIFERIDO,
        forma_pago: formaPago,
        ...(formaPago === PAGO_CUOTAS && diaDelAlta ? { dia_cargo: String(diaDelAlta) } : {}),
      }
    : enviados;

  /*
   * EL DOCUMENTO TERMINADO SE REVISA ANTES DE DARLO POR BUENO.
   *
   * Hasta ahora no lo revisaba nadie: si el PDF traía una casilla que la app no
   * sabía rellenar, el contrato se firmaba igual y salía con ese hueco en
   * blanco. Así se firmaron 42 contratos sin forma de pago marcada, cada uno
   * con su hora y su IP, y nadie se enteró hasta que se fue a mirar.
   *
   * Ojo con lo que significa un fallo aquí: la clienta ya ha rellenado todo lo
   * que se le pide (de eso se encarga `validateFields`), así que un hueco a
   * estas alturas es cosa nuestra —la plantilla y la app no encajan—. Por eso
   * no se le echa la culpa a ella en el mensaje, y por eso se avisa a la coach.
   */
  let fallosRelleno: string[] = [];
  let rellenoEnSitio = true;

  try {
    const template = await sbDownload(CONTRACT_BUCKET, tpl.file_path);
    const signedPdf = await buildSignedContractPdf({
      alRevisar: (fallos, enSitio) => { fallosRelleno = fallos; rellenoEnSitio = enSitio; },
      template,
      signaturePng: new Uint8Array(sigBytes),
      signerName,
      signerEmail: me,
      signedAt,
      ip,
      userAgent,
      version: tpl.version,
      kind: tpl.kind,
      title: tpl.title,
      fields: fieldsFor(tpl.kind),
      fieldValues: values,
      serviceStart,
    });
    /*
     * SI EL DOCUMENTO HA SALIDO CON HUECOS, NO SE FIRMA.
     *
     * Un contrato a medio rellenar firmado es peor que no tener contrato: pone
     * fecha, hora, IP y firma a un documento que luego no sostiene lo que tiene
     * que sostener, y da la sensación de estar cubierto sin estarlo.
     *
     * Aquí no se guarda nada: ni la firma, ni el PDF, ni la fila. La asignación
     * sigue pendiente y se puede volver a firmar en cuanto se arregle.
     */
    if (fallosRelleno.length) {
      console.error(`[contrato/firmar] ${tpl.title}: el documento sale con huecos →`, fallosRelleno.join("; "));
      const aviso = adminEmails();
      if (aviso.length) {
        sendPushToEmails(aviso, {
          title: "Un contrato no se ha podido firmar ⚠️",
          body: `${tpl.title} sale con huecos (${fallosRelleno.join("; ")}). La clienta no ha podido firmar.`,
          url: "/miembros/contratos",
        }).catch((e) => console.error("[contrato] push huecos", e));
      }
      return NextResponse.json({
        error: "El contrato no se ha podido generar completo, así que no lo hemos firmado. No es cosa tuya: ya hemos avisado a tu coach y te escribirá enseguida.",
      }, { status: 409 });
    }

    // Sin el correo de la clienta en el nombre: viaja en la URL firmada y se
    // queda en el historial del navegador de quien abra el documento. Quién
    // firmó qué ya consta en `contract_signatures`.
    const sigPath = `firmas/${anonPath("png")}`;
    const pdfPath = `firmados/${anonPath("pdf")}`;
    await sbUpload(CONTRACT_BUCKET, sigPath, sigBytes, "image/png");
    await sbUpload(CONTRACT_BUCKET, pdfPath, signedPdf, "application/pdf");
    await sbInsert("contract_signatures", {
      member_email: me,
      version: tpl.version,
      template_id: tpl.id,
      assignment_id: assignment.id,
      signer_name: signerName,
      signature_path: sigPath,
      signed_pdf_path: pdfPath,
      field_values: values,
      ip,
      user_agent: userAgent,
      signed_at: signedAt.toISOString(),
      ...(esContrato ? {
        inicio_servicio: inmediato ? OPCION_INMEDIATO : OPCION_DIFERIDO,
        reconoce_perdida: values.reconoce_perdida === true,
        condicion_cliente: typeof values.condicion_cliente === "string" ? values.condicion_cliente : null,
        nif_empresa: typeof values.nif_empresa === "string" ? values.nif_empresa.slice(0, 40) : null,
        service_start: soloDia(serviceStart),
        // Lo que se pactó sobre el dinero. Antes no se guardaba en ningún sitio.
        forma_pago: formaPago || null,
        dia_cargo: formaPago === PAGO_CUOTAS ? diaDelAlta || null : null,
        derechos_imagen: typeof values.derechos_imagen === "string" ? values.derechos_imagen : null,
        usos_imagen: Array.isArray(values.usos_imagen) ? values.usos_imagen.map(String) : null,
        canales_imagen: Array.isArray(values.canales_imagen) ? values.canales_imagen.map(String) : null,
        relleno_en_sitio: rellenoEnSitio,
      } : {}),
    });
    await sbUpdate("contract_assignments", `id=eq.${encodeURIComponent(assignment.id)}`, {
      status: "firmado",
      signed_at: signedAt.toISOString(),
    });

    // Si eligió esperar, se le cierra el acceso hasta el día que toca. El cron
    // le abre la puerta y le avisa cuando llega la fecha.
    if (esContrato && !inmediato) {
      await sbUpsert("profiles", {
        email: me,
        access_from: soloDia(serviceStart),
        updated_at: signedAt.toISOString(),
      }).catch((e) => console.error("[contrato/firmar] access_from", e));
    }
  } catch (err) {
    console.error("[contrato/firmar]", err);
    return NextResponse.json({ error: "No se pudo registrar tu firma. Inténtalo de nuevo." }, { status: 500 });
  }

  // Si con esta firma ya no le queda nada pendiente, es que acaba de terminar
  // el papeleo: le toca la bienvenida. Va por detrás de la respuesta —ella no
  // tiene por qué esperar a un correo— pero encargada a la plataforma, que si
  // no la función se congela al responder y el correo se pierde.
  try { waitUntil(bienvenidaSiProcede(me)); } catch { void bienvenidaSiProcede(me); }

  // Un contrato firmado es una venta: se apunta sola, para que la contabilidad
  // no dependa de acordarse. Va por detrás de la respuesta, como la bienvenida,
  // y si falla no rompe la firma: lo firmado está firmado.
  if (esContrato) {
    const venta = apuntarVentaDeContrato({
      email: me,
      titulo: tpl.title,
      assignmentId: assignment.id,
      firmadoEl: signedAt.toISOString(),
    });
    try { waitUntil(venta); } catch { void venta; }
  }

  // Aviso a la coach (no bloqueante).
  const admins = adminEmails();
  if (admins.length) {
    avisosPorEmail().then((si) => { if (si) return sendContractSignedNotice(admins, me, signerName, tpl.kind); })
      .catch((e) => console.error("[contrato] email", e));
    sendPushToEmails(admins, {
      title: `${tpl.kind === "anexo_salud" ? "Anexo de salud firmado" : "Contrato firmado"} ✍️`,
      body: `${signerName} ha firmado ${tpl.title}.`,
      url: `/miembros/clientas/${encodeURIComponent(me)}`,
    }).catch((e) => console.error("[contrato] push", e));
  }

  return NextResponse.json({ ok: true });
}
