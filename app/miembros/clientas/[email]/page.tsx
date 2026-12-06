import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import PlanUpload from "@/components/PlanUpload";
import VerComo from "@/components/VerComo";
import PlanMover from "@/components/PlanMover";
import AccesoDirecto from "@/components/AccesoDirecto";
import PlanDelete from "@/components/PlanDelete";
import PlanReleer from "@/components/PlanReleer";
import MacrosPlan from "@/components/MacrosPlan";
import PlanTypeSwitch from "@/components/PlanTypeSwitch";
import RenewalSetter from "@/components/RenewalSetter";
import ServiceEndSetter from "@/components/ServiceEndSetter";
import RemoveClient from "@/components/RemoveClient";
import WeightChart from "@/components/WeightChart";
import ContractAssign from "@/components/ContractAssign";
import CallAdd from "@/components/CallAdd";
import CallDelete from "@/components/CallDelete";
import SetupSql from "@/components/SetupSql";
import SupplementPlan from "@/components/SupplementPlan";
import Renovaciones from "@/components/Renovaciones";
import MapaEstrategia from "@/components/MapaEstrategia";
import { SESSION_COOKIE, verifySession, isAdmin } from "@/lib/members";
import { callDay, DEFAULT_TITLE, SETUP_SQL as CALLS_SQL, type MemberCall } from "@/lib/llamadas";
import { type Supplement } from "@/lib/suplementos";
import { GRUPOS, PROFILE_FIELDS, renewalInfo, serviceEndInfo, SERVICE_MONTHS, edadDe, fechaLarga, type Questionnaire } from "@/lib/profile";
import { isValidEmail, normalizeEmail } from "@/lib/email";
import { puedeGestionarClientas } from "@/lib/equipo";
import { ACTIONS } from "@/lib/activity";
import { sbSelect, sbSignedUrl, isMissingTable } from "@/lib/supabase";
import { CONTRACT_BUCKET, type ContractTemplate, type ContractSignature, type ContractAssignment } from "@/lib/contract";
import { leerAnexo } from "@/lib/anexo-salud";
import ExportarExpedientes from "@/components/ExportarExpedientes";
import { servicePct } from "@/lib/company";
import { faseEnCurso, SETUP_SQL as ESTRATEGIA_SQL, type Fase } from "@/lib/estrategia";
import { detectarMacros } from "@/lib/nutricion";
import { renovacionAlimentacion, renovacionEntrenamiento, hoyMadrid, diaDe } from "@/lib/renovaciones";
import { claveEjercicio, textoPeso, textoUltimaVez, ultimaVezPorEjercicio, type SerieGuardada } from "@/lib/entrenos";
import { compararEntreno, ejerciciosDe, nombresDe, type Ejercicio } from "@/lib/entreno";
import EntrenoProgreso from "@/components/EntrenoProgreso";

export const metadata: Metadata = { title: "Clienta", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Prof = {
  email: string; display_name: string | null; photo_path: string | null;
  questionnaire: Questionnaire | null; renewal_date: string | null; service_ends_at?: string | null;
  created_at?: string | null; terms_accepted_at?: string | null; terms_version?: string | null;
  questionnaire_completed_at?: string | null;
  full_name?: string | null; address?: string | null; postal_code?: string | null;
  contracts_exempt?: boolean | null; water_target_l?: number | null; steps_target?: number | null;
  onboarding_completed_at?: string | null;
  strategy_phase?: number | null;
};
type Plan = { id: string; type: string; title: string | null; note?: string | null; file_path: string; created_at: string; exercises?: unknown; semanas?: number | null; kcal?: number | null; protein_g?: number | null; contenido?: string | null; contenido_at?: string | null; estructura?: unknown };
type CheckIn = { weight: number | null; created_at: string; exercises?: unknown };
type Activity = { action: string; detail: string | null; created_at: string };

function fmtDate(d: string) {
  return new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "2-digit" });
}
/** Fecha y hora completas: es el formato que sirve como evidencia. */
function fmtFull(d: string) {
  return new Date(d).toLocaleString("es-ES", {
    day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
    timeZone: "Europe/Madrid",
  });
}
/**
 * Fecha de nacimiento tal y como la ve la coach: la fecha exacta y, entre
 * paréntesis, la edad de hoy ya calculada (que es lo que antes se preguntaba).
 *
 * Las clientas que respondieron al cuestionario anterior solo tienen la edad
 * guardada, y de una edad no se puede deducir la fecha. A ellas se les sigue
 * mostrando lo que dijeron, marcado para que no se confunda con un dato exacto.
 */
function nacimientoTexto(q: Questionnaire): string {
  const fecha = fechaLarga(q.fecha_nacimiento);
  if (fecha) {
    const edad = edadDe(q.fecha_nacimiento);
    return edad === null ? fecha : `${fecha} · ${edad} años`;
  }
  const heredada = (q.edad ?? "").trim();
  if (heredada) return `${heredada} años (edad del cuestionario anterior)`;
  return "—";
}

/*
 * Aquí el historial se lee en pasado («Entró»), que es como se cuenta algo que
 * ya ha ocurrido. Para todo lo que no esté en esta lista se usa el texto de
 * `lib/activity.ts`, que es la lista de verdad: así una acción nueva aparece
 * escrita en castellano desde el primer día en vez de salir su clave suelta,
 * que es lo que pasaba con el onboarding y los recordatorios.
 */
const ACTION_LABEL: Record<string, string> = {
  acceso: "Entró en la plataforma",
  plan_abierto: "Abrió un documento",
  plan_descargado: "Descargó un documento",
  contrato_abierto: "Abrió el contrato",
  herramienta_abierta: "Usó una herramienta",
  llamada_abierta: "Vio su llamada estratégica",
  onboarding_visto: "Vio un vídeo del onboarding",
  cuestionario_actualizado: "Cambió algo de su cuestionario",
};

export default async function ClientaPage({ params }: { params: { email: string } }) {
  const me = verifySession(cookies().get(SESSION_COOKIE)?.value);
  if (!me) redirect("/miembros/acceso");
  if (!(await puedeGestionarClientas(me))) redirect("/miembros");
  const esCeo = isAdmin(me);

  const member = normalizeEmail(decodeURIComponent(params.email));
  if (!isValidEmail(member)) redirect("/miembros/clientas");

  // Todas las lecturas independientes en paralelo (perfil, planes, check-ins,
  // firmas y estado de asignación de contratos/anexo).
  const [profile, plans, checkins, allTemplates, mySignatures, assignments] = await Promise.all([
    sbSelect<Prof>("profiles", `select=*&email=eq.${encodeURIComponent(member)}`)
      .then((r0) => r0[0] ?? null).catch((e) => { console.error(e); return null; }),
    // Ojo con el null: si la consulta falla NO se devuelve una lista vacía. Una
    // lista vacía se pinta igual que «esta clienta no tiene planes», y eso es
    // mentira justo cuando más asusta —al acabar de subir uno—. Con null la
    // pantalla puede decir que no ha podido cargarlos.
    sbSelect<Plan>("plans", `select=*&member_email=eq.${encodeURIComponent(member)}&order=created_at.desc`)
      .catch((e) => { console.error("[clienta] plans", e); return null; }),
    sbSelect<CheckIn>("check_ins", `select=weight,created_at,exercises&member_email=eq.${encodeURIComponent(member)}&order=created_at.asc`)
      .catch((e) => { console.error(e); return [] as CheckIn[]; }),
    sbSelect<ContractTemplate>("contract_templates", "select=*&order=created_at.desc")
      .catch(() => [] as ContractTemplate[]),
    sbSelect<ContractSignature>("contract_signatures", `select=*&member_email=eq.${encodeURIComponent(member)}&order=signed_at.desc`)
      .catch(() => [] as ContractSignature[]),
    sbSelect<ContractAssignment>("contract_assignments", `select=*&member_email=eq.${encodeURIComponent(member)}&order=assigned_at.desc`)
      .catch(() => [] as ContractAssignment[]),
  ]);
  // La firma más reciente marca "firmó el contrato" en los hitos.
  const contractSig: ContractSignature | null = mySignatures[0] ?? null;
  const tplById = new Map(allTemplates.map((t) => [t.id, t]));

  // Evidencia de uso del servicio. Cada consulta cae por su cuenta si su tabla
  // aún no existe, para que la ficha se siga viendo entera.
  const [activity, habitDays, seriesEntreno] = await Promise.all([
    sbSelect<Activity>("activity_log", `select=action,detail,created_at&member_email=eq.${encodeURIComponent(member)}&order=created_at.desc&limit=200`)
      .catch(() => [] as Activity[]),
    sbSelect<{ day: string }>("habit_logs", `select=day&member_email=eq.${encodeURIComponent(member)}`)
      .catch(() => [] as { day: string }[]),
    // Lo que ha apuntado entrenando. Antes había que esperar a la revisión
    // para saber si progresaba; esto se ve el mismo día.
    sbSelect<SerieGuardada & { session_id: string }>(
      "workout_sets",
      `select=session_id,ejercicio,serie,peso,reps,created_at&member_email=eq.${encodeURIComponent(member)}&order=created_at.desc&limit=600`
    ).catch(() => [] as (SerieGuardada & { session_id: string })[]),
  ]);

  // El mapa de fases: el suyo, y de qué otras clientas hay mapa para poder
  // copiarlo en vez de escribirlo veinticinco veces.
  let fases: Fase[] = [];
  let otrasConMapa: { email: string; nombre: string }[] = [];
  let estrategiaNeedSetup = false;
  try {
    const [mias, todas, nombres] = await Promise.all([
      sbSelect<Fase>("strategy_phases", `select=id,posicion,titulo,detalle&member_email=eq.${encodeURIComponent(member)}&order=posicion.asc`),
      sbSelect<{ member_email: string }>("strategy_phases", "select=member_email"),
      sbSelect<{ email: string; display_name: string | null }>("profiles", "select=email,display_name").catch(() => []),
    ]);
    fases = mias;
    const nombreDe = new Map(nombres.map((n) => [n.email, n.display_name || n.email]));
    otrasConMapa = Array.from(new Set(todas.map((t) => t.member_email)))
      .filter((e) => e !== member && !isAdmin(e))
      .map((e) => ({ email: e, nombre: nombreDe.get(e) ?? e }))
      .sort((x, y) => x.nombre.localeCompare(y.nombre, "es"));
  } catch (e) {
    if (isMissingTable(e)) estrategiaNeedSetup = true;
    else console.error("[clienta] estrategia", e);
  }
  // Para mover un plan a otra: se elige de una lista, no se teclea el correo.
  // Va aparte del bloque de arriba a propósito: ese se cae entero si falta su
  // tabla, y nos dejaría sin lista.
  const clientasParaMover = esCeo
    ? (await sbSelect<{ email: string; display_name: string | null }>("profiles", "select=email,display_name")
        .catch(() => [] as { email: string; display_name: string | null }[]))
        .filter((c) => c.email !== member && !isAdmin(c.email))
        .map((c) => ({ email: c.email, nombre: c.display_name || c.email }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    : [];

  const faseActual = faseEnCurso(fases, profile?.strategy_phase);

  // Llamadas estratégicas de esta clienta. Si la tabla aún no existe se avisa
  // con el SQL a mano, en vez de dejar la ficha a medias sin explicar por qué.
  let calls: MemberCall[] = [];
  let callsNeedSetup = false;
  try {
    calls = await sbSelect<MemberCall>(
      "member_calls",
      `select=*&member_email=eq.${encodeURIComponent(member)}&order=call_date.desc.nullslast,created_at.desc`
    );
  } catch (e) {
    if (isMissingTable(e)) callsNeedSetup = true;
    else console.error("[clienta] llamadas", e);
  }

  // Pauta de agua y suplementación. Si la tabla aún no existe se sigue
  // mostrando la ficha entera, solo que sin este apartado.
  let supplements: Supplement[] = [];
  try {
    supplements = await sbSelect<Supplement>(
      "member_supplements",
      `select=*&member_email=eq.${encodeURIComponent(member)}&order=created_at.asc`
    );
  } catch (e) { console.error("[clienta] suplementos", e); }

  const opened = activity.filter((a) => a.action === "plan_abierto" || a.action === "plan_descargado");
  const logins = activity.filter((a) => a.action === "acceso");
  const lastAccess = logins[0]?.created_at ?? null;

  // DÍAS DE USO VERIFICADOS. Cada check-in, cada día de hábitos y cada vídeo
  // exigió entrar en la plataforma y hacer algo, así que sirven para acreditar
  // uso real incluso antes de que existiera el registro de accesos.
  const dayOf = (iso: string) => iso.slice(0, 10);
  const activeDays = new Set<string>([
    ...checkins.map((c) => dayOf(c.created_at)),
    ...habitDays.map((h) => h.day),
    ...activity.map((a) => dayOf(a.created_at)),
  ]);
  const activeSorted = Array.from(activeDays).sort();
  const firstUse = activeSorted[0] ?? null;
  const lastUse = activeSorted[activeSorted.length - 1] ?? null;

  // null = no se han podido leer. Para todo lo que cuenta y calcula se usa la
  // lista vacía, pero el apartado de planes lo dice en vez de callárselo.
  const planesFallo = plans === null;
  const planes = plans ?? [];

  // Cuándo toca cambiarle cada planificación. Sale del último plan subido de
  // cada tipo: no hay fecha que mantener a mano, subir un plan reinicia el ciclo.
  // `planes` viene de la más reciente a la más antigua, así que el primero de
  // cada tipo es el último subido.
  const hoy = hoyMadrid();
  const ultimoDe = (t: string) => {
    const p = planes.find((x) => x.type === t);
    return p ? diaDe(p.created_at) : null;
  };
  // Lo que ha levantado entrenando, por ejercicio, con su fecha.
  const ultimoPorEjercicio = ultimaVezPorEjercicio(seriesEntreno);
  const sesionesContadas = new Set(seriesEntreno.map((x) => x.session_id)).size;
  const nombreDeClave = new Map<string, string>();
  for (const x of seriesEntreno) {
    const k = claveEjercicio(x.ejercicio);
    if (k && !nombreDeClave.has(k)) nombreDeClave.set(k, x.ejercicio);
  }
  const apuntadoEntrenando: { nombre: string; resumen: string; cuando: string }[] = [];
  nombreDeClave.forEach((nombre, clave) => {
    const u = ultimoPorEjercicio.get(clave);
    if (u && apuntadoEntrenando.length < 12) {
      apuntadoEntrenando.push({ nombre, resumen: textoUltimaVez(u), cuando: fmtDate(u.cuando) });
    }
  });

  const renovAlimentacion = renovacionAlimentacion(ultimoDe("nutricion"), hoy);
  const planEnt = planes.find((x) => x.type === "entrenamiento") ?? null;
  const renovEntrenamiento = renovacionEntrenamiento(ultimoDe("entrenamiento"), hoy, planEnt?.semanas ?? null);

  // PORCENTAJE DEL SERVICIO CONSUMIDO — fiel al apartado 6 de los Términos:
  // estrategia y planificación son el 70 %, seguimiento el 30 %.
  const svc = servicePct(profile?.renewal_date, planes.map((p) => p.created_at));
  const pct = svc?.pct ?? null;
  const cycleFrom = svc?.from ?? null;
  const cycleTo = svc?.to ?? null;
  const fmtDay = (d: Date) => d.toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" });

  // Hitos verificables, en orden cronológico: es lo que se aporta en una disputa.
  const milestones: { label: string; at: string | null }[] = [
    { label: "Alta en la plataforma", at: profile?.created_at ?? null },
    { label: `Aceptó las condiciones${profile?.terms_version ? ` (versión ${profile.terms_version})` : ""}`, at: profile?.terms_accepted_at ?? null },
    { label: "Entró por primera vez", at: logins.length ? logins[logins.length - 1].created_at : null },
    { label: "Completó el cuestionario", at: profile?.questionnaire_completed_at ?? null },
    { label: "Firmó el contrato", at: contractSig?.signed_at ?? null },
    { label: "Recibió su primer plan", at: planes.length ? planes[planes.length - 1].created_at : null },
    { label: "Abrió un documento por primera vez", at: opened.length ? opened[opened.length - 1].created_at : null },
    { label: "Hizo su primer check-in", at: checkins.length ? checkins[0].created_at : null },
  ].filter((m) => m.at);
  milestones.sort((a, b) => new Date(a.at as string).getTime() - new Date(b.at as string).getTime());

  // Solo lo que consta desde SIEMPRE. Los accesos y aperturas van aparte,
  // porque su registro empezó más tarde y un 0 aquí se leería, erróneamente,
  // como "no lo ha usado".
  const usage = [
    { v: activeDays.size, l: "días de uso" },
    { v: checkins.length, l: "check-ins" },
    { v: new Set(habitDays.map((h) => h.day)).size, l: "días de hábitos" },
    { v: planes.length, l: "planes recibidos" },
    { v: contractSig ? 1 : 0, l: "contrato firmado" },
  ];

  const q = profile?.questionnaire ?? {};
  const r = renewalInfo(profile?.renewal_date ?? null);
  const fin = serviceEndInfo(profile?.service_ends_at);

  // Gráfica y resumen de peso (solo pesos numéricos válidos). Ojo: una revisión
  // sin peso trae null, y Number(null) es 0: se descarta antes de convertir.
  const points = checkins
    .filter((c) => c.weight != null && Number(c.weight) > 0)
    .map((c) => ({ date: fmtDate(c.created_at), weight: Number(c.weight) }));
  const firstWeight = points.length ? points[0].weight : null;
  const lastWeight = points.length ? points[points.length - 1].weight : null;
  // Positivo = kg bajados.
  const lost = firstWeight != null && lastWeight != null ? Math.round((firstWeight - lastWeight) * 10) / 10 : null;

  /*
   * El enlace del plan no es el firmado de Supabase, que caduca en una hora:
   * es una dirección nuestra que firma al pulsarla, y que ya deja pasar a
   * quien gestiona clientas. Con el firmado dentro de la página, una ficha
   * abierta un rato y el plan pulsado después llevaba a un error de Supabase
   * —el mismo fallo que tenían ellas desde su app—.
   *
   * Se sigue firmando, pero solo para saber si el archivo está en el almacén.
   */
  const [plansWithUrl, signedPdfUrls] = await Promise.all([
    Promise.all(planes.map(async (p) => ({
      ...p,
      url: `/api/miembros/plan/${p.id}`,
      enElAlmacen: await sbSignedUrl("planes", p.file_path, 3600).then(() => true).catch(() => false),
    }))),
    Promise.all(mySignatures.map((s) => s.signed_pdf_path ? sbSignedUrl(CONTRACT_BUCKET, s.signed_pdf_path, 3600).catch(() => undefined) : Promise.resolve(undefined))),
  ]);
  const contratosFirmadosLista = mySignatures.map((s, i) => ({
    id: s.id,
    signedAt: s.signed_at,
    signerName: s.signer_name,
    title: (s.template_id && tplById.get(s.template_id)?.title) || "Contrato",
    kind: (s.template_id && tplById.get(s.template_id)?.kind) || "contrato",
    url: signedPdfUrls[i],
  }));
  const pendientes = assignments.filter((a) => a.status === "pendiente");

  /*
   * Lo que contestó en el anexo de salud.
   *
   * `mySignatures` viene ordenado por fecha descendente, así que la primera
   * firma de tipo anexo es la vigente: si lo firmó dos veces (se reasignó,
   * cambió algo), manda la última.
   */
  const firmaAnexo = mySignatures.find(
    (f) => f.template_id && tplById.get(f.template_id)?.kind === "anexo_salud",
  );
  const anexo = firmaAnexo ? leerAnexo(firmaAnexo.field_values, firmaAnexo.signed_at) : null;

  // Entrenamiento: progresión de la última revisión con ejercicios frente a la
  // anterior, con los mismos números que ve ella.
  let entrenoUltimo: ReturnType<typeof compararEntreno> = [];
  let entrenoFecha = "";
  {
    let previo: Ejercicio[] | null = null;
    for (const c of checkins) {
      const ej = ejerciciosDe(c.exercises);
      if (ej.length === 0) continue;
      entrenoUltimo = compararEntreno(ej, previo);
      entrenoFecha = fmtDate(c.created_at);
      previo = ej;
    }
  }
  const ejerciciosPlan = nombresDe((plans ?? []).find((p) => p.type === "entrenamiento")?.exercises);

  return (
    <>
      <AppShell admin ceo={esCeo} />
      <main className="app-main relative min-h-screen">
        <div className="container-content relative z-10 py-6 lg:py-12">
          <div className="flex items-center justify-between gap-4 mb-6 flex-wrap">
            <div>
              <span className="section-tag">Clienta</span>
              <h1 className="section-title text-2xl">{profile?.display_name || member}</h1>
              <p className="text-xs text-ink-subtle">{member}</p>
              {/* Lo que no le funciona casi nunca se ve desde aquí: se ve
                  desde su pantalla. Solo la coach. */}
              {esCeo && (
                <div className="mt-1.5">
                  <VerComo email={member} nombre={(profile?.display_name || member).split(" ")[0]} />
                  {/* Para invitadas y pruebas: que entre sin bienvenida ni
                      contrato. Avisa de lo que se salta antes de hacerlo. */}
                  <AccesoDirecto
                    email={member}
                    nombre={(profile?.display_name || member).split(" ")[0]}
                    yaEntra={!!profile?.onboarding_completed_at}
                  />
                </div>
              )}
              {profile?.terms_accepted_at ? (
                <>
                  <p className="text-xs text-brand mt-1">
                    ✓ Aceptó las condiciones el {fmtFull(profile.terms_accepted_at)}
                    {profile.terms_version ? ` · versión ${profile.terms_version}` : ""}
                  </p>
                  {(profile.full_name || profile.address || profile.postal_code) && (
                    <p className="text-xs text-ink-muted mt-1">
                      {profile.full_name}
                      {profile.address ? ` · ${profile.address}` : ""}
                      {profile.postal_code ? ` · ${profile.postal_code}` : ""}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs text-ink-subtle mt-1">
                  Sin aceptación registrada (clienta anterior a la pantalla de bienvenida).
                </p>
              )}
            </div>
            <Link href="/miembros/clientas" className="btn-outline text-sm px-5 py-2.5">← Clientas</Link>
          </div>

          {/* Renovación */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <h2 className="font-bold text-ink">Renovación del plan (mensual)</h2>
              <span className={`text-xs font-bold px-3 py-1 rounded-full ${r.urgent ? "bg-danger text-white" : "border border-line text-ink-muted"}`}>{r.text}</span>
            </div>
            <RenewalSetter member={member} current={profile?.renewal_date ?? undefined} />
          </div>

          {/* Vencimiento del servicio contratado. Va aparte de la renovación
              mensual a propósito: aquella se recalcula sola con cada plan, esta
              es la fecha en la que se le acaba lo que ha contratado. */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
              <h2 className="font-bold text-ink">Vencimiento del servicio ({SERVICE_MONTHS} meses)</h2>
              <span className={`text-xs font-bold px-3 py-1 rounded-full ${fin.urgent ? "bg-danger text-white" : "border border-line text-ink-muted"}`}>{fin.text}</span>
            </div>
            <p className="text-xs text-ink-subtle mb-4">
              {profile?.service_ends_at
                ? `Termina el ${new Date(profile.service_ends_at + "T12:00:00Z").toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" })}. Se puso solo al darla de alta; cámbialo solo si con ella pactaste otra cosa.`
                : `Esta clienta es anterior al cambio, por eso no tiene fecha. Las altas nuevas la reciben solas: ${SERVICE_MONTHS} meses desde el día del alta.`}
            </p>
            <ServiceEndSetter member={member} current={profile?.service_ends_at ?? undefined} />
          </div>

          {/* El mapa de la estrategia: por dónde va de su recorrido. */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <h2 className="font-bold text-ink">Mapa de la estrategia</h2>
              {faseActual !== null && fases.length > 0 && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-brand text-white">
                  Fase {faseActual} de {fases.length}
                </span>
              )}
            </div>
            {estrategiaNeedSetup ? (
              esCeo ? <SetupSql title="Falta un paso para poder usar el mapa de fases" sql={ESTRATEGIA_SQL} /> : <p className="text-sm text-ink-muted">El mapa de fases todavía no está activado.</p>
            ) : (
              <>
                <p className="text-xs text-ink-subtle mb-4">
                  Las fases las escribes tú. Ella las ve en su inicio en cuanto marques por cuál va;
                  mientras no lo marques, no ve nada.
                </p>
                <MapaEstrategia email={member} inicial={fases} actualInicial={faseActual} otras={otrasConMapa} />
              </>
            )}
          </div>

          {/* Progreso de peso */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <h2 className="font-bold text-ink">Progreso de peso</h2>
              {lost != null && (
                <span className={`text-xs font-bold px-3 py-1 rounded-full ${lost > 0 ? "bg-brand text-white" : lost < 0 ? "bg-danger text-white" : "border border-line text-ink-muted"}`}>
                  {lost > 0 ? `▼ ${lost.toLocaleString("es-ES")} kg bajados` : lost < 0 ? `▲ ${Math.abs(lost).toLocaleString("es-ES")} kg` : "Sin cambio"}
                </span>
              )}
            </div>
            {points.length > 0 && (
              <div className="grid grid-cols-3 gap-3 mb-5">
                <div className="text-center px-2 py-3 rounded-xl border border-line bg-page">
                  <div className="text-2xl font-extrabold text-ink leading-none">{firstWeight?.toLocaleString("es-ES")}</div>
                  <div className="text-[11px] text-ink-muted mt-1.5">peso inicial</div>
                </div>
                <div className="text-center px-2 py-3 rounded-xl border border-line bg-page">
                  <div className="text-2xl font-extrabold text-ink leading-none">{lastWeight?.toLocaleString("es-ES")}</div>
                  <div className="text-[11px] text-ink-muted mt-1.5">peso actual</div>
                </div>
                <div className="text-center px-2 py-3 rounded-xl border border-brand/40 bg-brand/5">
                  <div className="text-2xl font-extrabold text-brand leading-none">{lost != null ? `${lost > 0 ? "−" : lost < 0 ? "+" : ""}${Math.abs(lost).toLocaleString("es-ES")}` : "—"}</div>
                  <div className="text-[11px] text-ink-muted mt-1.5">kg en total</div>
                </div>
              </div>
            )}
            <p className="text-sm text-ink-muted mb-3">
              Nombre de clienta: <span className="font-bold text-ink">“{profile?.display_name || member}”</span>
            </p>
            <WeightChart points={points} />
          </div>

          {/* Renovación de la planificación */}
          <div className="card-dark p-6 !transform-none mb-6">
            <h2 className="font-bold text-ink mb-1">Renovación de la planificación</h2>
            <p className="text-xs text-ink-subtle mb-4">
              Se cuenta desde el último plan que le subiste. Al subirle uno nuevo, el contador vuelve a empezar solo.
            </p>
            <Renovaciones alimentacion={renovAlimentacion} entrenamiento={renovEntrenamiento} semanas={planEnt?.semanas ?? null} />
          </div>

          {/* Progresión de entrenamiento: lo que apunta en cada revisión */}
          {(entrenoUltimo.length > 0 || ejerciciosPlan.length > 0) && (
            <div className="card-dark p-6 !transform-none mb-6">
              <h2 className="font-bold text-ink mb-1">Entrenamiento</h2>
              {ejerciciosPlan.length > 0 && (
                <p className="text-xs text-ink-muted mb-3">Ejercicios del plan vigente: {ejerciciosPlan.join(" · ")}</p>
              )}
              {apuntadoEntrenando.length > 0 && (
                <div className="rounded-xl bg-page p-4 mb-4">
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-2">
                    Lo que ha apuntado entrenando · {sesionesContadas} {sesionesContadas === 1 ? "sesión" : "sesiones"}
                  </p>
                  <ul className="flex flex-col gap-1.5">
                    {apuntadoEntrenando.map((e) => (
                      <li key={e.nombre} className="flex items-baseline gap-3 text-sm">
                        <span className="flex-1 min-w-0 truncate text-ink">{e.nombre}</span>
                        <span className="text-ink-muted">{e.resumen}</span>
                        <span className="text-ink-subtle text-xs whitespace-nowrap">{e.cuando}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {entrenoUltimo.length > 0 ? (
                <>
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-2">Última revisión con ejercicios ({entrenoFecha}) frente a la anterior</p>
                  <div className="rounded-xl bg-page"><EntrenoProgreso progreso={entrenoUltimo} /></div>
                </>
              ) : apuntadoEntrenando.length === 0 ? (
                <p className="text-sm text-ink-muted">Todavía no ha apuntado pesos ni repeticiones. Le saldrán en su próxima revisión.</p>
              ) : (
                <p className="text-sm text-ink-muted">Su primera revisión con ejercicios llegará con los pesos ya puestos.</p>
              )}
            </div>
          )}

          {/* Subir planes */}
          <div className="card-dark p-6 !transform-none mb-6">
            <h2 className="font-bold text-ink mb-4">Subir plan</h2>
            <PlanUpload member={member} />
            {planesFallo ? (
              <p role="alert" className="mt-5 rounded-lg border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
                No se han podido cargar sus planes ahora mismo. <strong>No se ha borrado nada</strong>: es un
                fallo al consultarlos. Recarga la página en un momento.
              </p>
            ) : plansWithUrl.length === 0 ? (
              <p className="mt-5 text-xs text-ink-subtle">Todavía no le has subido ningún plan.</p>
            ) : (
              <div className="mt-5 flex flex-col gap-2">
                <p className="text-xs text-ink-muted">Planes subidos:</p>
                {plansWithUrl.map((p) => (
                  <div key={p.id} className="rounded-lg border border-line px-4 py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm text-ink min-w-0">
                        {p.type === "nutricion" ? "🥗 Nutrición" : "🏋️ Entrenamiento"}{p.title ? ` · ${p.title}` : ""}
                        <span className="text-ink-subtle text-xs"> · {new Date(p.created_at).toLocaleDateString("es-ES")}</span>
                      </span>
                      <span className="flex items-center gap-3 shrink-0">
                        {/* Si no está en el almacén, el plan está roto para la
                            clienta. Antes simplemente no salía «Ver» y no había
                            forma de saberlo desde aquí. */}
                        {p.enElAlmacen
                          ? <a href={p.url} target="_blank" rel="noopener noreferrer" className="min-h-[40px] inline-flex items-center text-brand text-sm">Ver</a>
                          : <span className="text-danger text-xs" title="El archivo no está disponible. Vuelve a subirlo.">⚠️ sin archivo</span>}
                        <PlanTypeSwitch id={p.id} type={p.type} />
                        {/* Subir sí, borrar no: el equipo no puede deshacer lo que ya está entregado. */}
                        {esCeo && <PlanDelete id={p.id} label={p.type === "nutricion" ? "nutrición" : "entrenamiento"} />}
                      </span>
                    </div>
                    {/* Mover a otra clienta: dos nombres parecidos y el plan
                        acaba en la ficha equivocada. Antes había que borrarlo
                        y volver a subirlo, perdiendo la lectura y la fecha. */}
                    {esCeo && clientasParaMover.length > 0 && (
                      <PlanMover
                        id={p.id}
                        etiqueta={`${p.type === "nutricion" ? "Nutrición" : "Entrenamiento"}${p.title ? ` · ${p.title}` : ""}`}
                        clientas={clientasParaMover}
                      />
                    )}
                    {/* Un plan de entrenamiento que no se pudo leer deja a la
                        clienta sin ejercicios que apuntar, y hasta ahora solo
                        lo sabía ella. */}
                    {p.type === "entrenamiento" && !p.estructura && p.contenido_at && (
                      <PlanReleer id={p.id} />
                    )}
                    {p.type === "nutricion" && (
                      <div className="border-t border-line mt-1.5 pt-1.5">
                        <MacrosPlan
                          planId={p.id}
                          kcal={p.kcal ?? null}
                          proteina={p.protein_g ?? null}
                          detectado={detectarMacros(p.contenido)}
                        />
                      </div>
                    )}
                    {p.note && <p className="text-xs text-ink-muted mt-1.5 whitespace-pre-wrap border-t border-line pt-1.5">💬 {p.note}</p>}
                    {nombresDe(p.exercises).length > 0 && <p className="text-xs text-ink-muted mt-1.5 border-t border-line pt-1.5">Ejercicios: {nombresDe(p.exercises).join(" · ")}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pauta diaria: agua, pasos y suplementación */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
              <h2 className="font-bold text-ink">Agua, pasos y suplementación</h2>
              {supplements.length > 0 && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-brand text-white">
                  💊 {supplements.length} {supplements.length === 1 ? "suplemento" : "suplementos"}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-subtle mb-5">
              Le aparece en su perfil: el agua y los pasos junto a sus hábitos, y los suplementos junto a su plan.
            </p>
            <SupplementPlan member={member} agua={profile?.water_target_l ?? null} pasosObjetivo={profile?.steps_target ?? null} items={supplements} />
          </div>

          {/* Llamadas estratégicas: el enlace de la grabación de cada una */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
              <h2 className="font-bold text-ink">Llamadas estratégicas</h2>
              {calls.length > 0 && (
                <span className="text-xs font-bold px-3 py-1 rounded-full bg-brand text-white">
                  📞 {calls.length} {calls.length === 1 ? "llamada" : "llamadas"}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-subtle mb-4">
              Pega aquí el enlace de la grabación de su llamada. Le aparece en su perfil, en la pestaña «Llamadas»,
              y solo la ve ella.
            </p>

            {callsNeedSetup ? (
              esCeo ? <SetupSql title="Falta un paso para poder subir llamadas" sql={CALLS_SQL} /> : <p className="text-sm text-ink-muted">Las llamadas todavía no están activadas.</p>
            ) : (
              <>
                <CallAdd member={member} />

                {calls.length > 0 && (
                  <div className="mt-5 flex flex-col gap-2">
                    <p className="text-xs font-bold text-ink-subtle uppercase tracking-wide">Llamadas subidas</p>
                    {calls.map((c) => (
                      <div key={c.id} className="rounded-lg border border-line px-4 py-2.5">
                        <div className="flex items-center justify-between gap-3">
                          {/* Título y fecha en dos líneas: en el móvil, con todo
                              en una, la fecha se cortaba y era justo el dato que
                              distingue una llamada de otra. */}
                          <span className="min-w-0">
                            <span className="block text-sm text-ink truncate">📞 {c.title || DEFAULT_TITLE}</span>
                            <span className="block text-xs text-ink-subtle">{callDay(c)}</span>
                          </span>
                          <span className="flex items-center gap-3 shrink-0">
                            <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-h-[40px] inline-flex items-center text-brand text-sm">Ver</a>
                            <CallDelete id={c.id} />
                          </span>
                        </div>
                        {c.note && (
                          <p className="text-xs text-ink-muted mt-1.5 whitespace-pre-wrap border-t border-line pt-1.5">💬 {c.note}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Contratos: asignar + estado + firmados. Solo el CEO: ahí dentro
              están el DNI, la dirección y los PDFs firmados de cada clienta. */}
          {esCeo && (
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
              <h2 className="font-bold text-ink">Contratos y anexo de salud</h2>
              <div className="flex items-center gap-2 flex-wrap">
                {pendientes.length > 0 && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-warn/20 text-warn border border-warn/40">
                    ⏳ {pendientes.length} pendiente{pendientes.length === 1 ? "" : "s"} de firma
                  </span>
                )}
                {contratosFirmadosLista.length > 0 && (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-brand text-white">
                    ✍️ {contratosFirmadosLista.length} firmado{contratosFirmadosLista.length === 1 ? "" : "s"}
                  </span>
                )}
              </div>
            </div>

            <ContractAssign
              memberEmail={member}
              templates={allTemplates.filter((t) => t.active)}
              assignments={assignments.map((a) => ({ id: a.id, template_id: a.template_id, status: a.status }))}
              exempt={profile?.contracts_exempt !== false}
            />

            {contratosFirmadosLista.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-bold text-ink-subtle uppercase tracking-wide mb-2">Documentos firmados</p>
                <div className="flex flex-col gap-2">
                  {contratosFirmadosLista.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-line px-4 py-2.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${c.kind === "anexo_salud" ? "bg-warn text-black" : "bg-brand text-white"}`}>
                            {c.kind === "anexo_salud" ? "Anexo salud" : "Contrato"}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-ink truncate mt-1">{c.title}</p>
                        <p className="text-xs text-ink-muted">
                          Firmado por {c.signerName} el {new Date(c.signedAt).toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" })}
                        </p>
                      </div>
                      {c.url ? (
                        <a href={c.url} target="_blank" rel="noopener noreferrer" className="min-h-[40px] inline-flex items-center text-brand text-sm font-semibold shrink-0">Descargar</a>
                      ) : (
                        <span className="text-ink-subtle text-xs shrink-0">No disponible</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          )}

          {/* Uso del servicio: evidencia para disputas y reclamaciones */}
          <div className="card-dark p-6 !transform-none mb-6">
            <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
              <h2 className="font-bold text-ink">Uso del servicio</h2>
              {lastAccess && <span className="text-xs text-ink-muted">Último acceso: {fmtFull(lastAccess)}</span>}
            </div>
            <p className="text-xs text-ink-subtle mb-4">
              Registro de la actividad de la clienta. Útil para acreditar que el servicio se ha prestado y utilizado.
            </p>

            {/* Porcentaje del ciclo pagado ya consumido */}
            {pct != null && cycleFrom && cycleTo && (
              <div className="rounded-xl border border-brand/30 bg-brand/5 p-4 mb-5">
                <div className="flex items-end justify-between gap-3 flex-wrap mb-2">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-brand">Servicio consumido</p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Ciclo del {fmtDay(cycleFrom)} al {fmtDay(cycleTo)}
                    </p>
                  </div>
                  <span className="text-3xl font-extrabold leading-none text-ink">{pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-page overflow-hidden">
                  <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
                </div>
                <p className="text-[11px] text-ink-subtle mt-2">
                  Parte del servicio ya prestada en el ciclo en curso, según el reparto contractual
                  <strong className="text-ink"> 70 % estrategia y planificación / 30 % seguimiento y adaptaciones</strong>.
                  Al entregar el plan del ciclo, el contador salta al 70 %; el 30 % restante se prorratea el resto del ciclo.
                </p>
              </div>
            )}

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-3">
              {usage.map((u) => (
                <div key={u.l} className="text-center px-2 py-3 rounded-xl border border-line bg-page">
                  <div className="text-2xl font-extrabold leading-none text-ink">{u.v}</div>
                  <div className="text-[10px] text-ink-muted mt-1.5 leading-tight">{u.l}</div>
                </div>
              ))}
            </div>

            {firstUse && lastUse && (
              <p className="text-sm text-ink-muted mb-5">
                Usó la plataforma en <strong className="text-ink">{activeDays.size} días distintos</strong>,
                entre el {fmtDay(new Date(firstUse + "T00:00:00Z"))} y el {fmtDay(new Date(lastUse + "T00:00:00Z"))}.
                Cada uno de esos días requirió entrar en su área privada.
              </p>
            )}


            {milestones.length > 0 && (
              <>
                <p className="text-xs font-bold text-ink-subtle uppercase tracking-wide mb-2">Hitos</p>
                <div className="flex flex-col gap-1.5 mb-5">
                  {milestones.map((m) => (
                    <div key={m.label} className="flex items-start justify-between gap-3 text-sm border-b border-line pb-1.5">
                      <span className="text-ink-muted">{m.label}</span>
                      <span className="text-ink text-xs shrink-0 text-right">{fmtFull(m.at as string)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <p className="text-xs font-bold text-ink-subtle uppercase tracking-wide mb-2">Actividad reciente</p>
            {activity.length === 0 ? (
              <p className="text-sm text-ink-subtle">
                Todavía no hay entradas: el registro detallado acaba de activarse. Se irá llenando con cada
                acceso y cada documento que abra a partir de ahora.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto">
                {activity.slice(0, 60).map((a, i) => (
                  <div key={i} className="flex items-start justify-between gap-3 text-sm border-b border-line pb-1.5">
                    <span className="text-ink-muted">
                      {ACTION_LABEL[a.action] ?? ACTIONS[a.action as keyof typeof ACTIONS] ?? a.action}
                      {a.detail ? <span className="text-ink-subtle"> · {a.detail}</span> : ""}
                    </span>
                    <span className="text-ink text-xs shrink-0 text-right">{fmtFull(a.created_at)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Salud declarada en el anexo. Se LEE de la firma, no se copia:
              el documento firmado es el que vale y no se toca desde aquí.
              Lo ve quien gestiona clientas, igual que el cuestionario (que ya
              lleva lesiones y alergias); el DNI y el domicilio siguen siendo
              solo del CEO, arriba. */}
          {anexo && (
            <div className="card-dark p-6 !transform-none mb-6">
              <div className="flex items-center justify-between gap-3 flex-wrap mb-1">
                <h2 className="font-bold text-ink">Salud declarada en el anexo</h2>
                {anexo.avisos > 0 ? (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-warn-soft text-warn">
                    {anexo.avisos} respuesta{anexo.avisos === 1 ? "" : "s"} que mirar
                  </span>
                ) : (
                  <span className="text-xs font-bold px-3 py-1 rounded-full bg-success-soft text-success">
                    Cribado sin incidencias
                  </span>
                )}
              </div>
              <p className="text-xs text-ink-subtle mb-4">
                Lo que firmó el {fmtDate(anexo.firmadoEl)}. Para cambiarlo hay que volver a firmar el anexo:
                aquí no se edita.
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                {anexo.respuestas.map((r) => (
                  <div
                    key={r.key}
                    className={`${r.ancho ? "sm:col-span-2" : ""} ${
                      r.aviso ? "rounded-lg bg-warn-soft px-3 py-2 -mx-1" : ""
                    }`}
                  >
                    <p className="text-xs text-ink-subtle">{r.label}</p>
                    <p className={`text-sm whitespace-pre-wrap ${r.aviso ? "font-bold text-warn" : "text-ink"}`}>
                      {r.valor}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cuestionario */}
          <div className="card-dark p-6 !transform-none">
            <h2 className="font-bold text-ink mb-4">Cuestionario</h2>
            {Object.keys(q).length === 0 ? (
              <p className="text-sm text-ink-subtle">La clienta aún no ha rellenado su cuestionario.</p>
            ) : (
              <div className="flex flex-col gap-5">
                {GRUPOS.map((grupo) => {
                  const campos = PROFILE_FIELDS.filter((f) => (f.grupo ?? GRUPOS[0]) === grupo);
                  if (campos.length === 0) return null;
                  return (
                    <section key={grupo}>
                      <h3 className="text-xs font-bold uppercase tracking-[0.12em] text-accent-ink mb-2 pb-1.5 border-b border-line">
                        {grupo}
                      </h3>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {campos.map((f) => (
                          <div key={f.id} className={f.filas && f.filas > 2 ? "sm:col-span-2" : ""}>
                            <p className="text-xs text-ink-subtle">{f.label}</p>
                            {f.id === "fecha_nacimiento" ? (
                              <p className="text-sm text-ink">{nacimientoTexto(q)}</p>
                            ) : (
                              <p className="text-sm text-ink whitespace-pre-wrap">{q[f.id] || "—"}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-6">
            <ExportarExpedientes email={member} />
          </div>

          {/* Zona de eliminación. Solo el CEO. */}
          {esCeo && (
            <div className="card-dark p-6 !transform-none mt-6 border-danger/20">
              <h2 className="font-bold text-ink mb-1">Eliminar clienta</h2>
              <p className="text-sm text-ink-muted mb-4">Le quita el acceso al área de miembros. Sus datos no se borran.</p>
              <RemoveClient email={member} />
            </div>
          )}
        </div>
      </main>
    </>
  );
}
