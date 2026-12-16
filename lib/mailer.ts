/**
 * Envío del email de verificación vía Resend (https://resend.com).
 *
 * Requiere RESEND_API_KEY. El remitente (RESEND_FROM) debe pertenecer a un
 * dominio verificado en Resend para poder enviar a cualquier destinatario;
 * mientras no se verifique el dominio, Resend solo permite enviar al email de
 * la propia cuenta (modo prueba).
 */

import { waitUntil } from "@vercel/functions";
import { fetchWithTimeout } from "@/lib/http";
import { TEXTO_DIA_LLAMADA, TEXTO_DIA_LLAMADA_SINGULAR, TEXTO_HORA_LLAMADA } from "@/lib/llamada-grupal";
import { enlaceSala } from "@/lib/ajustes";
import { SITE_URL, MEMBER_AREA_URL } from "@/lib/config";
import { APERTURA_2, DESPEDIDA_1, DESPEDIDA_2, PASOS } from "@/lib/bienvenida-texto";

const FROM = process.env.RESEND_FROM ?? "Fit con Aurena <onboarding@resend.dev>";

/**
 * EL COLOR DE MARCA DE LOS CORREOS.
 *
 * Un email no puede leer las variables CSS de la app (Gmail borra los <link> y
 * no resuelve `var()`), así que aquí el hex va literal. Para que no acabe
 * copiado por veinte plantillas, está UNA vez y las plantillas lo interpolan:
 *
 *  · MARCA        el rosa de la marca. 4,7:1 sobre blanco: vale para un botón
 *                 con texto blanco encima.
 *  · MARCA_HONDA  el mismo rosa, más hondo. 7,2:1 sobre blanco: es el que
 *                 llevan el texto y los titulares, donde hay que LEER.
 *  · MARCA_CLARA  el rosa para fondo oscuro (el modo oscuro de Gmail). 7,9:1
 *                 sobre la tarjeta oscura.
 */
const MARCA = "#D62E63";
const MARCA_HONDA = "#A61F4B";
const MARCA_CLARA = "#FF8FB3";

export async function sendVerificationEmail(to: string, confirmUrl: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    throw new Error("RESEND_API_KEY no configurada");
  }

  const subject = "Confirma tu email para acceder al contenido gratuito";
  const text =
    `Confirma tu email para acceder al contenido gratuito de Fit con Aurena.\n\n` +
    `Accede aquí: ${confirmUrl}\n\n` +
    `Así nos aseguramos de que el correo es tuyo. El enlace caduca en 24 horas. ` +
    `Si no lo has solicitado, ignora este mensaje.`;

  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 28px;letter-spacing:-0.5px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:26px;font-weight:800;margin:0 0 16px;line-height:1.2;">Confirma tu email</h1>
      <p style="color:#A0A0A0;line-height:1.65;margin:0 0 28px;font-size:15px;">
        Estás a un clic de acceder a tu <strong style="color:#fff;">contenido gratuito</strong>.
        Pulsa el botón para confirmar que este correo es tuyo y entrar al instante.
      </p>
      <a href="${confirmUrl}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:15px 30px;border-radius:12px;font-size:15px;">
        Acceder al contenido
      </a>
      <p style="color:#666;font-size:13px;line-height:1.6;margin:30px 0 0;">
        El enlace caduca en 24 horas. Si no has solicitado nada, puedes ignorar este mensaje.
      </p>
    </div>
  </div>`;

  await send({ to, subject, html, text });
}

interface SendArgs {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  /** Ficheros que van pegados al correo. `content` es el fichero en base64. */
  attachments?: { filename: string; content: string }[];
}

/**
 * Envía por Resend, con reintentos.
 *
 * Antes se abortaba a los 8 segundos y ese correo se perdía sin más: en los
 * registros aparecían envíos cortados por tiempo. Un correo perdido no es un
 * detalle — puede ser el enlace de acceso de una clienta nueva —, así que se da
 * más margen y se reintenta ante un corte de tiempo, un fallo de red o un error
 * temporal de Resend (429 o 5xx). Un rechazo definitivo (dirección inválida,
 * clave mal) no se reintenta: fallaría igual.
 */
/**
 * Un envío, con `waitUntil`.
 *
 * Por aquí pasan TODOS los correos. Muchos se lanzan sin esperarlos —la coach
 * no tiene por qué aguardar a que salga un aviso para que su subida termine—,
 * y en Vercel la función se congela en cuanto sale la respuesta: el envío a
 * medias se aborta y el correo no llega, sin que nadie se entere. Ya pasaba
 * con las notificaciones push y con el registro de uso.
 *
 * Quien sí lo espera (el enlace de acceso, por ejemplo) no nota nada: se
 * devuelve la misma promesa, y los reintentos de dentro siguen igual.
 */
async function send(args: SendArgs): Promise<void> {
  const tarea = enviarCorreo(args);
  // A `waitUntil` se le da una copia que NUNCA falla: si se le diera la buena
  // y nadie recogiera el fallo —hay rutas que lanzan el aviso con un `.then`
  // suelto—, el rechazo sin recoger puede tumbar la función. Quien llama
  // sigue recibiendo la promesa de verdad, con su error.
  try { waitUntil(tarea.catch(() => {})); } catch { /* en local el proceso sigue vivo */ }
  return tarea;
}

async function enviarCorreo({ to, subject, html, text, replyTo, attachments }: SendArgs): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error("RESEND_API_KEY no configurada");

  const payload: Record<string, unknown> = { from: FROM, to, subject, html, text };
  if (replyTo) payload.reply_to = replyTo;
  if (attachments?.length) payload.attachments = attachments;

  const INTENTOS = 3;
  let ultimo = new Error("Resend: no se pudo enviar");

  for (let intento = 1; intento <= INTENTOS; intento++) {
    const r = await enviarUnaVez(apiKey, payload);
    if (r.ok) return;
    ultimo = r.error;
    if (!r.reintentable || intento === INTENTOS) break;
    await new Promise((res) => setTimeout(res, intento * 1000));
  }

  throw ultimo;
}

type Intento = { ok: true } | { ok: false; error: Error; reintentable: boolean };

/** Un solo envío. Distingue lo que merece otro intento de lo que no. */
async function enviarUnaVez(apiKey: string, payload: Record<string, unknown>): Promise<Intento> {
  try {
    const res = await fetchWithTimeout("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }, 12000);

    if (res.ok) return { ok: true };

    const body = await res.text().catch(() => "");
    // El código va pegado al error: sin él, arriba solo se puede adivinar por
    // qué no salió un correo, y «no le llegó a 11 clientas» sin motivo no
    // sirve para arreglarlo.
    const error = Object.assign(new Error(`Resend send failed (${res.status}): ${body}`), { status: res.status });
    return {
      ok: false,
      error,
      // Saturación o avería de Resend: reintentable. Un 4xx (dirección mal,
      // clave inválida) fallaría igual, así que no se insiste.
      reintentable: res.status === 429 || res.status >= 500,
    };
  } catch (err) {
    // Corte por tiempo o fallo de red: es justo el caso que perdía correos.
    return { ok: false, error: err instanceof Error ? err : new Error(String(err)), reintentable: true };
  }
}

/** Notifica al equipo de una nueva solicitud del servicio (/aplicar). */
export async function sendApplicationNotification(args: {
  to: string;
  nombre: string;
  email: string;
  telefono: string;
  qualified: boolean;
  answersText: string;
  motivacion?: string;
}): Promise<void> {
  const verdict = args.qualified ? "✅ CALIFICA" : "❌ NO califica";
  const subject = `${args.qualified ? "✅" : "❌"} Nueva solicitud — ${args.nombre} (${verdict})`;

  const text =
    `Nueva solicitud del servicio\n\n` +
    `Resultado: ${verdict}\n\n` +
    `Nombre: ${args.nombre}\n` +
    `Email: ${args.email}\n` +
    `Teléfono/WhatsApp: ${args.telefono}\n\n` +
    `Respuestas:\n${args.answersText}\n` +
    (args.motivacion ? `\nMotivación / objetivo:\n${args.motivacion}\n` : "");

  const color = args.qualified ? "#16a34a" : "#dc2626";
  const html = `
  <div style="font-family:Inter,Helvetica,Arial,sans-serif;color:#0A0A0A;padding:24px;max-width:560px;margin:0 auto;">
    <h2 style="margin:0 0 8px;">Nueva solicitud del servicio</h2>
    <p style="font-size:18px;font-weight:800;color:${color};margin:0 0 20px;">${verdict}</p>
    <table style="border-collapse:collapse;font-size:14px;margin-bottom:20px;">
      <tr><td style="padding:4px 12px 4px 0;color:#666;">Nombre</td><td style="padding:4px 0;font-weight:600;">${args.nombre}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#666;">Email</td><td style="padding:4px 0;font-weight:600;">${args.email}</td></tr>
      <tr><td style="padding:4px 12px 4px 0;color:#666;">Teléfono/WhatsApp</td><td style="padding:4px 0;font-weight:600;">${args.telefono}</td></tr>
    </table>
    <pre style="white-space:pre-wrap;background:#f6f6f6;border-radius:8px;padding:16px;font-size:13px;line-height:1.5;font-family:inherit;">${args.answersText}</pre>
    ${args.motivacion ? `<p style="color:#666;margin:16px 0 4px;font-size:13px;">Motivación / objetivo:</p><p style="background:#f6f6f6;border-radius:8px;padding:16px;font-size:14px;line-height:1.5;white-space:pre-wrap;">${args.motivacion}</p>` : ""}
  </div>`;

  await send({ to: args.to, subject, html, text, replyTo: args.email });
}

/** Avisa a la coach de que una clienta ha firmado el contrato. */
export async function sendContractSignedNotice(
  to: string[], member: string, name: string, kind?: string
): Promise<void> {
  // El anexo de salud y el contrato llegaban con el MISMO asunto: dos correos
  // idénticos seguidos por la misma clienta, y pareciendo que algo se había
  // enviado dos veces por error.
  const que = kind === "anexo_salud" ? "el anexo de salud" : "el contrato";
  const url = `${SITE_URL}/miembros/clientas/${encodeURIComponent(member)}`;
  const subject = `✍️ ${name} ha firmado ${que}`;
  const text = `${name} (${member}) ha firmado ${que}. Descárgalo firmado en su ficha: ${url}`;
  const html = `
  <div style="font-family:Inter,Helvetica,Arial,sans-serif;color:#0A0A0A;padding:24px;max-width:520px;margin:0 auto;">
    <h2 style="margin:0 0 8px;">Firmado ✍️</h2>
    <p style="font-size:14px;line-height:1.5;"><strong>${name}</strong> (${member}) ha firmado ${que}.</p>
    <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;margin-top:8px;">Ver y descargar firmado</a>
  </div>`;
  await send({ to, subject, html, text });
}


/**
 * EL CORREO DEL ALTA: su acceso Y su plan de acción, con el PDF pegado.
 *
 * Antes este correo solo decía «aquí tienes tu enlace». Ahora es lo primero
 * que lee del programa, así que lleva las dos cosas que necesita el primer
 * día: por dónde entrar y qué hacer cuando entre.
 *
 * VA EN UN SOLO CORREO A PROPÓSITO. Mandar el acceso y el plan por separado,
 * con un minuto de diferencia, hace que uno de los dos se quede sin abrir; y
 * el que se queda sin abrir siempre es el segundo.
 *
 * Los seis pasos NO están escritos aquí: se leen de `lib/bienvenida-texto.ts`,
 * que es de donde los saca también el PDF. Si la coach cambia un paso, cambia
 * en los dos sitios o no cambia en ninguno.
 */
export async function sendWelcomeEmail(to: string, loginUrl: string): Promise<void> {
  const subject = "¡Bienvenida a FITCON®! Tu plan de acción";

  const pasos = PASOS.map((p) => `${p.n}. ${p.titulo}`);

  const text =
    `¡Bienvenida a la gran familia FITCON®!\n\n` +
    `${APERTURA_2[0]}\n\n` +
    `TU PLAN DE ACCIÓN\n\nEstos son tus primeros pasos:\n\n` +
    `${pasos.join("\n")}\n\n` +
    `Los tienes explicados uno a uno en el PDF que va adjunto a este correo.\n\n` +
    `Entra a tu área privada aquí: ${loginUrl}\n\n` +
    `Si el enlace no funciona, entra en ${SITE_URL}/miembros/acceso con este mismo correo.\n\n` +
    `${DESPEDIDA_1} ${DESPEDIDA_2}`;

  const listaHtml = PASOS.map((p) => `
      <tr>
        <td style="vertical-align:top;padding:0 10px 12px 0;color:${MARCA_CLARA};font-weight:800;font-size:15px;white-space:nowrap;">${p.n}.</td>
        <td style="vertical-align:top;padding:0 0 12px;color:#ffffff;font-weight:700;font-size:14px;line-height:1.45;">${p.titulo}</td>
      </tr>`).join("");

  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:520px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 28px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:24px;font-weight:800;margin:0 0 16px;line-height:1.3;">¡Bienvenida a la gran familia FITCON®!</h1>
      <p style="color:#A0A0A0;line-height:1.65;margin:0 0 28px;font-size:15px;">
        ${APERTURA_2[0]}
      </p>

      <p style="color:${MARCA_CLARA};font-weight:800;font-size:13px;letter-spacing:.08em;margin:0 0 6px;">TU PLAN DE ACCIÓN</p>
      <p style="color:#A0A0A0;line-height:1.65;margin:0 0 16px;font-size:15px;">Estos son tus primeros pasos:</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:0 0 22px;">
        ${listaHtml}
      </table>
      <p style="color:#A0A0A0;line-height:1.65;margin:0 0 28px;font-size:14px;">
        Los tienes explicados uno a uno en el <strong style="color:#fff;">PDF que va adjunto</strong> a este correo.
      </p>

      <a href="${loginUrl}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:15px 30px;border-radius:12px;font-size:15px;">
        Entrar a mi área
      </a>
      <p style="color:#666;font-size:13px;line-height:1.6;margin:22px 0 0;">
        ¿El botón no funciona? Entra en fitconaurena.com/miembros/acceso con este mismo email.
      </p>
      <p style="color:${MARCA_CLARA};font-weight:800;font-size:15px;margin:28px 0 0;">${DESPEDIDA_1} ${DESPEDIDA_2}</p>
    </div>
  </div>`;

  await send({ to, subject, html, text, attachments: await adjuntoPlan() });
}

/**
 * El PDF del plan de acción, listo para pegarlo al correo.
 *
 * `pdf-lib` se carga aquí dentro y no arriba porque `lib/mailer.ts` lo importa
 * media aplicación: con un `import` normal, una ruta que solo manda un código
 * de seis cifras se llevaría la librería de PDF por delante.
 *
 * SI EL PDF FALLA, EL CORREO SALE IGUAL. Este correo lleva el enlace de acceso
 * de una clienta que acaba de pagar; quedarse sin entrar porque no se ha
 * podido dibujar un adjunto sería mucho peor que recibirlo sin adjunto.
 */
async function adjuntoPlan(): Promise<{ filename: string; content: string }[]> {
  try {
    const { pdfBienvenida, NOMBRE_PDF } = await import("@/lib/pdf-bienvenida");
    const bytes = await pdfBienvenida();
    return [{ filename: NOMBRE_PDF, content: Buffer.from(bytes).toString("base64") }];
  } catch (err) {
    console.error("[mailer] no se pudo generar el PDF de bienvenida", err);
    return [];
  }
}

/**
 * El acceso de un entrenador o nutricionista.
 *
 * Es otro correo distinto al de la clienta a propósito: a él no le damos la
 * bienvenida a un programa, le damos una herramienta de trabajo y le decimos
 * en una línea qué puede hacer con ella.
 */
export async function sendAccesoEquipo(to: string, nombre: string | null, loginUrl: string): Promise<void> {
  const hola = nombre?.trim() ? `Hola, ${nombre.trim()}` : "Hola";
  const subject = "Tu acceso al Programa FITCON";
  const text =
    `${hola}.\n\nYa tienes acceso al área de trabajo del Programa FITCON: las fichas de las clientas, ` +
    `sus planificaciones, sus revisiones y su seguimiento.\n\nEntra aquí: ${loginUrl}\n\n` +
    `Para entrar otra vez más adelante: ${SITE_URL}/miembros/acceso con este mismo correo. ` +
    `Te llegará un código de seis cifras.`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 28px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:24px;font-weight:800;margin:0 0 16px;">${hola} 👋</h1>
      <p style="color:#A0A0A0;line-height:1.65;margin:0 0 28px;font-size:15px;">
        Ya tienes acceso al <strong style="color:#fff;">área de trabajo</strong> del Programa FITCON:
        las fichas de las clientas, sus planificaciones, sus revisiones y su seguimiento.
      </p>
      <a href="${loginUrl}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:15px 30px;border-radius:12px;font-size:15px;">
        Entrar al área de trabajo
      </a>
      <p style="color:#666;font-size:13px;line-height:1.6;margin:30px 0 0;">
        Para entrar otra vez más adelante, ve a ${SITE_URL}/miembros/acceso con este mismo correo:
        te llegará un código de seis cifras.
      </p>
    </div>
  </div>`;
  await send({ to, subject, html, text });
}

/**
 * La bienvenida de verdad: cuando ya está todo firmado y entra a su área.
 *
 * El correo del alta es logística —«aquí tienes tu enlace»—. Este es el otro:
 * llega cuando ha terminado de firmar, que es el momento en que deja de hacer
 * papeleo y empieza el programa. Le dice qué tiene, por dónde empezar y que
 * hay alguien al otro lado.
 *
 * `tienePlan` cambia una frase: prometerle un plan que su coach todavía no ha
 * subido es la forma más rápida de que el primer día sea una decepción.
 */
export function bienvenidaFirmada(
  opts: { nombre?: string | null; coach: string }
): { subject: string; html: string; text: string } {
  const nombre = (opts.nombre ?? "").trim().split(/\s+/)[0] || "";
  const url = `${SITE_URL}/miembros`;
  const coach = escapeHtml(opts.coach);

  // Esto es una bienvenida, no un manual ni un aviso. Nada de contratos, nada
  // de condiciones, nada de lo que le va a costar. Hoy solo toca celebrar que
  // ha empezado.
  const subject = nombre
    ? `Bienvenida al Programa FITCON, ${nombre} 💚`
    : "Bienvenida al Programa FITCON 💚";

  const text =
    `${nombre ? `Bienvenida, ${nombre}.` : "Bienvenida."}\n\n` +
    `Hoy empieza tu transformación.\n\n` +
    `No el lunes que viene, ni cuando pase el verano, ni cuando llegue el momento perfecto. Hoy.\n\n` +
    `Estás a punto de descubrir de lo que eres capaz, y te vas a sorprender. Porque esto no es un mes ` +
    `de buenas intenciones: es tu futuro. Tu energía, tus fuerzas, y la manera en que te vas a mirar al ` +
    `espejo dentro de unos meses.\n\n` +
    `Y no lo vas a hacer sola. Yo voy contigo, paso a paso, desde hoy.\n\n` +
    `Dentro te espera todo lo tuyo, preparado para ti. Entra y empieza.\n\n` +
    `${url}\n\n` +
    `Esto es solo el principio${nombre ? `, ${nombre}` : ""}.\n\n` +
    `Vamos a por ello. — ${opts.coach}`;

  /*
   * POR QUÉ ESTE CORREO ES CLARO Y NO OSCURO.
   *
   * El fondo negro se veía mal en los dos modos, y no es cosa del diseño: en
   * modo oscuro, Gmail le da la vuelta a los colores por su cuenta y un correo
   * que ya era oscuro acaba con texto claro sobre fondo claro. Y si un cliente
   * se come el fondo pero respeta el color de la letra —pasa—, el texto blanco
   * desaparece sobre blanco.
   *
   * Con un correo claro eso no ocurre: el texto es oscuro, y si alguien lo
   * invierte, queda claro sobre oscuro, que se sigue leyendo. Encima aquí se
   * declaran los DOS modos a mano, para que quien respete `prefers-color-scheme`
   * use estos colores y no los que se invente.
   *
   * El rosa de marca sobre blanco da 4,7:1: llega justo para texto normal y de
   * sobra para un botón con letra blanca. Aun así el texto rosa y el botón usan
   * el rosa hondo (7,2:1), que se lee sin esfuerzo y es el mismo color.
   */
  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<style>
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (prefers-color-scheme: dark) {
    .fondo   { background:#141310 !important; }
    .tarjeta { background:#1E1D1A !important; }
    .tinta   { color:#F3F0EA !important; }
    .suave   { color:#B3ADA3 !important; }
    .acento  { color:${MARCA_CLARA} !important; }
    .raya    { background:#33302A !important; }
    .boton   { background:${MARCA} !important; }
  }
</style>
</head>
<body class="fondo" style="margin:0;padding:0;background:#F4F2EE;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="fondo" style="background:#F4F2EE;">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" class="tarjeta" style="max-width:520px;background:#FFFFFF;border-radius:18px;">
          <tr>
            <td style="padding:40px 32px;font-family:Inter,Helvetica,Arial,sans-serif;">

              <p class="tinta" style="font-weight:900;font-size:20px;margin:0 0 34px;letter-spacing:-0.5px;color:#1C1B19;">fit<span class="acento" style="color:${MARCA_HONDA};">con</span>aurena</p>

              <p class="acento" style="margin:0 0 12px;color:${MARCA_HONDA};font-size:13px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;">Programa FITCON</p>
              <h1 class="tinta" style="font-size:32px;font-weight:800;margin:0 0 10px;line-height:1.12;letter-spacing:-0.7px;color:#1C1B19;">
                ${nombre ? `Bienvenida, ${escapeHtml(nombre)}` : "Bienvenida"} 💚
              </h1>
              <p class="acento" style="font-size:21px;font-weight:700;color:${MARCA_HONDA};margin:0 0 28px;line-height:1.3;letter-spacing:-0.3px;">
                Hoy empieza tu transformación.
              </p>

              <p class="tinta" style="color:#2A2825;line-height:1.75;margin:0 0 20px;font-size:17px;">
                No el lunes que viene, ni cuando pase el verano, ni cuando llegue el momento perfecto.
                <strong class="tinta" style="color:#1C1B19;">Hoy.</strong>
              </p>
              <p class="tinta" style="color:#2A2825;line-height:1.75;margin:0 0 20px;font-size:17px;">
                Estás a punto de descubrir de lo que eres capaz, y te vas a sorprender. Porque esto no es un mes de
                buenas intenciones: <strong class="tinta" style="color:#1C1B19;">es tu futuro.</strong> Tu energía, tus
                fuerzas, y la manera en que te vas a mirar al espejo dentro de unos meses.
              </p>
              <p class="tinta" style="color:#2A2825;line-height:1.75;margin:0 0 32px;font-size:17px;">
                Y no lo vas a hacer sola. <strong class="tinta" style="color:#1C1B19;">Yo voy contigo</strong>, paso a paso, desde hoy.
              </p>

              <p class="suave" style="color:#615C55;line-height:1.7;margin:0 0 22px;font-size:16px;">
                Dentro te espera todo lo tuyo, preparado para ti.
              </p>

              <table role="presentation" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="boton" style="background:${MARCA_HONDA};border-radius:12px;">
                    <a href="${url}" style="display:inline-block;color:#FFFFFF;font-family:Inter,Helvetica,Arial,sans-serif;font-weight:700;text-decoration:none;padding:17px 40px;font-size:17px;">
                      Entrar y empezar
                    </a>
                  </td>
                </tr>
              </table>

              <div class="raya" style="height:1px;background:#E7E2D9;margin:38px 0 26px;font-size:0;line-height:0;">&nbsp;</div>

              <p class="tinta" style="color:#1C1B19;font-size:19px;font-weight:800;line-height:1.4;margin:0 0 10px;letter-spacing:-0.3px;">
                Esto es solo el principio${nombre ? `, ${escapeHtml(nombre)}` : ""}.
              </p>
              <p class="suave" style="color:#615C55;font-size:16px;line-height:1.6;margin:0;">
                Vamos a por ello. — <strong class="tinta" style="color:#1C1B19;">${coach}</strong>
              </p>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, html, text };
}

export async function sendBienvenidaFirmada(
  to: string,
  opts: { nombre?: string | null; coach: string }
): Promise<void> {
  await send({ to, ...bienvenidaFirmada(opts) });
}

/** Avisa a la clienta de que su coach respondió a su check-in. */
export async function sendCheckinReplyEmail(to: string): Promise<void> {
  const subject = "Tu coach te ha escrito sobre tu revisión";
  const url = `${SITE_URL}/miembros/checkins`;
  const text = `Tu coach te ha escrito sobre tu última revisión. Entra a verlo: ${url}`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 24px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:22px;font-weight:800;margin:0 0 14px;">Tu coach te ha respondido 💬</h1>
      <p style="color:#A0A0A0;line-height:1.6;margin:0 0 26px;font-size:15px;">Tu coach te ha escrito sobre tu última revisión. Entra para verlo.</p>
      <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">Ver mi revisión</a>
    </div>
  </div>`;
  await send({ to, subject, html, text });
}

/** Aviso a la clienta sobre el estado de su plan (secuencia de espera + disponible). */
export async function sendPlanUpdateEmail(
  to: string,
  opts: { subject: string; heading: string; message: string; cta?: string }
): Promise<void> {
  const url = `${SITE_URL}/miembros/perfil`;
  const cta = opts.cta ?? "Ir a mi área";
  const text = `${opts.heading}\n\n${opts.message}\n\nEntra: ${url}`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 24px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:22px;font-weight:800;margin:0 0 14px;">${opts.heading}</h1>
      <p style="color:#A0A0A0;line-height:1.6;margin:0 0 26px;font-size:15px;">${opts.message}</p>
      <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">${cta}</a>
    </div>
  </div>`;
  await send({ to, subject: opts.subject, html, text });
}

/** Escapa el texto que se incrusta en el HTML del email, para que un `<` o un
 * `&` sueltos no rompan el maquetado del correo. */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Comunicado de la coach a una clienta. */
export async function sendAnnouncementEmail(to: string, opts: { title: string; body: string }): Promise<void> {
  const url = `${SITE_URL}/miembros/comunicados`;
  const subject = `📣 ${opts.title}`;
  const text = `${opts.title}\n\n${opts.body}\n\nVer en tu área: ${url}`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 24px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <p style="color:${MARCA};font-size:12px;font-weight:700;letter-spacing:1px;margin:0 0 8px;">COMUNICADO</p>
      <h1 style="font-size:22px;font-weight:800;margin:0 0 14px;">${escapeHtml(opts.title)}</h1>
      <p style="color:#A0A0A0;line-height:1.6;margin:0 0 26px;font-size:15px;white-space:pre-wrap;">${escapeHtml(opts.body)}</p>
      <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">Ver comunicados</a>
    </div>
  </div>`;
  await send({ to, subject, html, text });
}

// Sala de la videollamada. Preferimos CALL_URL (solo servidor); se mantiene
// NEXT_PUBLIC_CALL_URL por compatibilidad con la configuración anterior.
// El enlace lo guarda la coach desde su Panel (lib/ajustes); la variable de
// entorno queda de respaldo.

/** Recordatorio de la videollamada grupal (día y hora en lib/llamada-grupal). */
export async function sendCallReminder(to: string): Promise<void> {
  const CALL_URL = await enlaceSala();
  const subject = `📹 Hoy videollamada grupal a las ${TEXTO_HORA_LLAMADA}`;
  const text = `¡Hoy es ${TEXTO_DIA_LLAMADA_SINGULAR}! Nos vemos en la videollamada grupal a las ${TEXTO_HORA_LLAMADA} (hora de Madrid).\n\nEntra a la sala: ${CALL_URL}`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 24px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:22px;font-weight:800;margin:0 0 14px;">Hoy videollamada grupal 📹</h1>
      <p style="color:#A0A0A0;line-height:1.6;margin:0 0 24px;font-size:15px;">Te esperamos hoy a las <strong style="color:#fff;">${TEXTO_HORA_LLAMADA} (Madrid)</strong>.</p>
      <a href="${CALL_URL}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">Acceder a la sala</a>
    </div>
  </div>`;
  await send({ to, subject, html, text });
}

/**
 * Recordatorio para que la clienta suba su revisión (check-in).
 *
 * El texto lo decide `textoAviso` según lo que se haya retrasado: no es lo
 * mismo el aviso del propio día 1 que el tercero, cinco días después.
 */
export async function sendCheckinReminder(
  to: string,
  aviso?: { subject: string; heading: string; message: string }
): Promise<void> {
  const a = aviso ?? {
    subject: "📸 Toca tu revisión",
    heading: "Toca tu revisión 📸",
    message: "Sube tu peso y tus 3 fotos (frente, perfil y espaldas) para seguir tu progreso.",
  };
  const url = `${SITE_URL}/miembros/checkins`;
  const text = `${a.message}\n\nHazla aquí: ${url}`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 24px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:22px;font-weight:800;margin:0 0 14px;">${escapeHtml(a.heading)}</h1>
      <p style="color:#A0A0A0;line-height:1.6;margin:0 0 24px;font-size:15px;">${escapeHtml(a.message)}</p>
      <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">Hacer mi revisión</a>
    </div>
  </div>`;
  await send({ to, subject: a.subject, html, text });
}

/**
 * Se acabó el plazo de espera que la clienta eligió en el Anexo II-A: hoy
 * empieza su programa de verdad.
 */
export async function sendEsperaTerminada(to: string): Promise<void> {
  const url = MEMBER_AREA_URL;
  const subject = "🚀 Hoy empieza tu programa";
  const text = `Se han cumplido los catorce días que elegiste esperar. Tu área ya está abierta: ${url}`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 24px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:22px;font-weight:800;margin:0 0 14px;">Hoy empieza tu programa 🚀</h1>
      <p style="color:#A0A0A0;line-height:1.6;margin:0 0 24px;font-size:15px;">Se han cumplido los catorce días que elegiste esperar antes de comenzar. Tu área ya está abierta: entra y empezamos.</p>
      <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:14px 28px;border-radius:12px;">Entrar a mi área</a>
    </div>
  </div>`;
  await send({ to, subject, html, text });
}

/** Avisa a la coach en cuanto una clienta sube su revisión. */
export async function sendCheckinDoneNotice(to: string[], quien: string, quincena: string): Promise<void> {
  const url = `${SITE_URL}/miembros/checkins`;
  const subject = `✅ ${quien} ha subido su revisión`;
  const text = `${quien} acaba de subir su revisión del ${quincena}.\n\nVerla: ${url}`;
  const html = `
  <div style="font-family:Inter,Helvetica,Arial,sans-serif;color:#0A0A0A;padding:24px;max-width:520px;margin:0 auto;">
    <h2 style="margin:0 0 8px;">Revisión subida ✅</h2>
    <p style="font-size:14px;line-height:1.5;"><strong>${escapeHtml(quien)}</strong> acaba de subir su revisión del ${escapeHtml(quincena)}.</p>
    <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;margin-top:8px;">Ver la revisión</a>
  </div>`;
  await send({ to, subject, html, text });
}

/**
 * Parte para la coach: quién ha hecho la revisión de la quincena y quién no.
 * Las que faltan van primero, que es lo que hay que mirar.
 */
export async function sendCheckinReport(
  to: string[],
  quincena: string,
  hechas: string[],
  faltan: string[]
): Promise<void> {
  const url = `${SITE_URL}/miembros/checkins`;
  const total = hechas.length + faltan.length;
  const subject = faltan.length === 0
    ? `✅ Revisión del ${quincena}: las ${total} hechas`
    : `⏳ Revisión del ${quincena}: faltan ${faltan.length} de ${total}`;

  const lista = (nombres: string[]) =>
    nombres.length === 0
      ? `<p style="font-size:14px;color:#666;margin:0 0 16px;">Ninguna.</p>`
      : `<ul style="font-size:14px;line-height:1.7;margin:0 0 16px;padding-left:20px;">${nombres.map((n) => `<li>${escapeHtml(n)}</li>`).join("")}</ul>`;

  const text =
    `Revisión del ${quincena} — ${hechas.length} de ${total} hechas.\n\n` +
    `SIN HACER (${faltan.length}):\n${faltan.map((n) => `  · ${n}`).join("\n") || "  ninguna"}\n\n` +
    `Hechas (${hechas.length}):\n${hechas.map((n) => `  · ${n}`).join("\n") || "  ninguna"}\n\n${url}`;

  const html = `
  <div style="font-family:Inter,Helvetica,Arial,sans-serif;color:#0A0A0A;padding:24px;max-width:520px;margin:0 auto;">
    <h2 style="margin:0 0 4px;">Revisión del ${escapeHtml(quincena)}</h2>
    <p style="font-size:14px;color:#666;margin:0 0 20px;">${hechas.length} de ${total} hechas.</p>
    <h3 style="font-size:15px;margin:0 0 6px;">Sin hacer (${faltan.length})</h3>
    ${lista(faltan)}
    <h3 style="font-size:15px;margin:0 0 6px;">Hechas (${hechas.length})</h3>
    ${lista(hechas)}
    <a href="${url}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;margin-top:8px;">Ver las revisiones</a>
  </div>`;
  await send({ to, subject, html, text });
}

/** Envía el enlace mágico de acceso + código (para la app instalada). */
export async function sendMagicLink(to: string, loginUrl: string, code: string): Promise<void> {
  const subject = "Tu acceso al área de miembros — Fit con Aurena";
  const text =
    `Para entrar desde el navegador, pulsa este enlace:\n${loginUrl}\n\n` +
    `Si usas la app instalada, escribe este código: ${code}\n\n` +
    `Caduca en 15 minutos. Si no lo has solicitado, ignora este mensaje.`;
  const html = `
  <div style="background:#0A0A0A;color:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif;padding:40px 24px;">
    <div style="max-width:480px;margin:0 auto;">
      <p style="font-weight:900;font-size:20px;margin:0 0 28px;letter-spacing:-0.5px;">fit<span style="color:${MARCA};">con</span>aurena</p>
      <h1 style="font-size:24px;font-weight:800;margin:0 0 16px;">Tu acceso al área de miembros</h1>
      <p style="color:#A0A0A0;line-height:1.65;margin:0 0 20px;font-size:15px;">
        Desde el navegador, pulsa el botón:
      </p>
      <a href="${loginUrl}" style="display:inline-block;background:${MARCA};color:#ffffff;font-weight:700;text-decoration:none;padding:15px 30px;border-radius:12px;font-size:15px;">
        Entrar al área de miembros
      </a>
      <p style="color:#A0A0A0;line-height:1.6;margin:28px 0 6px;font-size:15px;">
        Si usas la <strong style="color:#fff;">app instalada</strong>, escribe este código:
      </p>
      <p style="font-size:34px;font-weight:900;letter-spacing:8px;color:${MARCA};margin:0;">${code}</p>
      <p style="color:#666;font-size:13px;line-height:1.6;margin:24px 0 0;">
        Caduca en 15 minutos. Si no lo has solicitado, ignora este mensaje.
      </p>
    </div>
  </div>`;
  await send({ to, subject, html, text });
}


/*
 * ENVIAR LO MISMO A MUCHAS CLIENTAS, SIN QUE SE PIERDAN POR EL CAMINO.
 *
 * EL FALLO QUE ARREGLA. Al publicar un comunicado se lanzaban TODOS los
 * correos a la vez (`Promise.allSettled` sobre la lista entera). Resend limita
 * cuántos acepta por segundo y devuelve 429 al resto; los reintentos de dentro
 * salían también a la vez, así que volvían a chocar. En los registros de
 * producción quedó «[comunicados] 11 avisos fallaron»: once clientas no
 * recibieron el aviso y nadie se enteró.
 *
 * El cron no tenía este problema porque recorre a las clientas de una en una,
 * con `await` dentro del bucle. Esto hace lo mismo pero de dos en dos, que es
 * el ritmo que Resend admite con seguridad en cualquiera de sus planes.
 */
/**
 * Por qué no salió un correo, en una frase que se pueda enseñar.
 *
 * El texto crudo de Resend no se enseña: lleva dentro detalles del envío que
 * no pintan nada en la pantalla de la coach. Lo que necesita saber es qué
 * hacer: una dirección rechazada se arregla en la lista; un corte, volviendo
 * a intentarlo.
 */
export function motivoDeFallo(err: unknown): string {
  const status = (err as { status?: number })?.status;
  if (status === 429) return "límite de envío alcanzado";
  if (status === 403) return "dirección bloqueada";
  if (typeof status === "number" && status >= 400 && status < 500) return "dirección rechazada";
  if (typeof status === "number" && status >= 500) return "avería del servicio de correo";
  return "no respondió";
}

const A_LA_VEZ = 2;
const VENTANA_MS = 1100;

export type Fallo<T> = { item: T; motivo: string };

export async function enviarPorTandas<T>(
  lista: T[],
  enviar: (x: T) => Promise<void>,
  opts?: { presupuestoMs?: number },
): Promise<{ enviados: number; fallidos: Fallo<T>[]; pendientes: T[] }> {
  // Una función de Vercel muere al minuto. Con presupuesto, lo que no quepa se
  // devuelve como «pendiente» para terminarlo en segundo plano, en vez de que
  // la función se corte a medias y nadie sepa por dónde iba.
  const limite = Date.now() + (opts?.presupuestoMs ?? Number.POSITIVE_INFINITY);
  const fallidos: Fallo<T>[] = [];
  let enviados = 0;

  for (let i = 0; i < lista.length; i += A_LA_VEZ) {
    if (Date.now() > limite) return { enviados, fallidos, pendientes: lista.slice(i) };

    const tanda = lista.slice(i, i + A_LA_VEZ);
    const empezo = Date.now();
    const res = await Promise.allSettled(tanda.map(enviar));
    res.forEach((r, k) => {
      if (r.status === "fulfilled") enviados++;
      else fallidos.push({ item: tanda[k], motivo: motivoDeFallo(r.reason) });
    });

    const falta = VENTANA_MS - (Date.now() - empezo);
    if (i + A_LA_VEZ < lista.length && falta > 0) {
      await new Promise((res) => setTimeout(res, falta));
    }
  }

  return { enviados, fallidos, pendientes: [] };
}
