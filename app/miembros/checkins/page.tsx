import Link from "next/link";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import CheckinForm from "@/components/CheckinForm";
import AdminCheckinReply from "@/components/AdminCheckinReply";
import WeightChart from "@/components/WeightChart";
import ProgressSummary from "@/components/ProgressSummary";
import PhotoLightbox from "@/components/PhotoLightbox";
import EntrenoProgreso from "@/components/EntrenoProgreso";
import CheckinsBuscador, { type FichaBusqueda } from "@/components/CheckinsBuscador";
import ComparativaRevision from "@/components/ComparativaRevision";
import { Grupo, NotaCoach, Privado } from "@/components/Grupo";
import { adminEmails, isAdmin } from "@/lib/members";
import { requireMember } from "@/lib/guard";
import { puedeGestionarClientas, soloClientas } from "@/lib/equipo";
import { sbSelect } from "@/lib/supabase";
import { periodoDe, proximaRevision, todayMadrid, NORMA } from "@/lib/revisiones";
import { resumenQuincena } from "@/lib/quincena";
import RecordarRevision, { type SinSubir } from "@/components/RecordarRevision";
import { diaDe, fechaCorta } from "@/lib/renovaciones";
import { comparacionDeFotos } from "@/lib/comparativa-fotos";
import { comparar, objetivoDe } from "@/lib/progreso";
import { compararEntreno, ejerciciosDe, nombresDe, llevaPeso, type Ejercicio, type Progreso } from "@/lib/entreno";
import { leerPlanSinBloquear } from "@/lib/planes";
import { claveEjercicio, ultimaVezPorEjercicio, type SerieGuardada } from "@/lib/entrenos";
import { avancePorEjercicio, textoAvance } from "@/lib/progreso-entreno";
import Comparador, { type FotoRevision } from "@/components/Comparador";
import FotosAntesYAhora, { type ParFirmado } from "@/components/FotosAntesYAhora";
import { isValidEmail, normalizeEmail } from "@/lib/email";

export const metadata: Metadata = { title: "Revisiones", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type CheckIn = {
  id: string;
  member_email: string;
  weight: number | null;
  note: string | null;
  photo_path: string | null;
  photo_front: string | null;
  photo_side: string | null;
  photo_back: string | null;
  coach_reply: string | null;
  coach_reply_at: string | null;
  created_at: string;
  waist: number | null;
  hips: number | null;
  chest: number | null;
  arm: number | null;
  thigh: number | null;
  glute?: number | null;
  back?: number | null;
  exercises?: unknown;
  /** De 1 a 5: cómo de contenta estaba ese mes. */
  rating?: number | null;
  /** Lo que contestó de su quincena, en casillas. */
  pasos_media?: number | null;
  agua_media?: number | null;
  dias_entreno?: number | null;
  cumplimiento?: number | null;
  comidas_fuera?: number | null;
};

/** Las estrellas, para leerlas de un vistazo en la lista. */
function Estrellas({ n, titulo }: { n: number; titulo?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={titulo} aria-label={`${n} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"
          fill={i <= n ? "rgb(var(--c-warn))" : "none"}
          stroke={i <= n ? "rgb(var(--c-warn))" : "rgb(var(--c-line-strong))"}
          strokeWidth="2" strokeLinejoin="round">
          <path d="M12 3.3l2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.7 6.7 19.5l1.1-5.9L3.5 9.5l5.9-.8L12 3.3z" />
        </svg>
      ))}
    </span>
  );
}

/** El plan de entrenamiento vigente, con lo que hace falta para leerlo. */
type PlanEntreno = {
  id: string;
  type: string;
  title: string | null;
  file_path?: string | null;
  contenido?: string | null;
  contenido_at?: string | null;
  estructura?: unknown;
  exercises?: unknown;
};

// Mismo orden que el formulario (de arriba abajo del cuerpo).
const MEASURE_LABELS: { key: keyof CheckIn; label: string }[] = [
  { key: "chest", label: "Pecho" },
  { key: "back", label: "Espalda" },
  { key: "arm", label: "Brazo" },
  { key: "waist", label: "Cintura" },
  { key: "hips", label: "Cadera" },
  { key: "glute", label: "Glúteo" },
  { key: "thigh", label: "Cuádriceps" },
];

/** Un valor numérico de verdad. `Number(null)` es 0 y pasaría por un peso de
 * cero kilos: una revisión sin peso no puede acabar dibujada como «0,0». */
/** «68,4 kg», con coma, que es como se lee aquí. Sin dato, un guion. */
function kilos(v: unknown): string {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? `${n.toLocaleString("es-ES", { maximumFractionDigits: 1 })} kg` : "—";
}

function hayNumero(v: unknown): boolean {
  if (v === null || v === undefined || v === "") return false;
  const n = Number(v);
  return Number.isFinite(n) && n > 0;
}

/** «hoy a las 10:32», «ayer», «el 2 de octubre». Para la marca del recordatorio. */
function cuandoSeLeAviso(iso: string | undefined): string | null {
  if (!iso) return null;
  const cuando = new Date(iso);
  const dia = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(x);
  const hoy = dia(new Date());
  const ayer = dia(new Date(Date.now() - 86400000));
  const hora = cuando.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
  if (dia(cuando) === hoy) return `hoy a las ${hora}`;
  if (dia(cuando) === ayer) return `ayer a las ${hora}`;
  return `el ${cuando.toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" })}`;
}

function fmt(d: string) {
  return new Date(d).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "2-digit" });
}
const fechaLarga = (d: string) => new Date(d).toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });

/** Índice de quincena (dos por mes) de una fecha ISO, en horario de Madrid. */
function quincenaIndex(iso: string): number {
  const d = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(iso));
  const [y, m, day] = d.split("-").map(Number);
  return (y * 12 + (m - 1)) * 2 + (day >= 15 ? 1 : 0);
}

/** Revisiones seguidas: quincenas consecutivas con al menos una, hasta la
 * quincena en curso o la anterior (si la de ahora aún no toca o no está). */
function revisionesSeguidas(fechas: string[], hoy: string): number {
  if (!fechas.length) return 0;
  const qs = Array.from(new Set(fechas.map(quincenaIndex))).sort((a, b) => a - b);
  const ahora = quincenaIndex(hoy + "T12:00:00Z");
  const ultima = qs[qs.length - 1];
  if (ahora - ultima > 1) return 0;
  let n = 1;
  for (let i = qs.length - 1; i > 0; i--) {
    if (qs[i] - qs[i - 1] === 1) n++;
    else break;
  }
  return n;
}

/**
 * Las fotos NO van con el enlace firmado de Supabase, que caduca en una hora.
 * No se piden al pintar la pantalla: las miniaturas llevan `loading="lazy"` y
 * se piden al llegar con el scroll, y la grande solo al tocarla. Una pantalla
 * abierta un rato se quedaba en blanco al bajar. Estas direcciones firman al
 * pedirlas y no caducan nunca.
 */
function withPhoto(rows: CheckIn[]) {
  return rows.map((r) => {
    const make = (path: string | null, label: string, cual: string) =>
      path
        ? {
            label,
            url: `/api/miembros/checkin/foto/${r.id}?cual=${cual}`,
            thumb: `/api/miembros/checkin/foto/${r.id}?cual=${cual}&w=500`,
          }
        : null;
    const photos = [
      make(r.photo_front, "Frente", "frente"),
      make(r.photo_side, "Perfil", "perfil"),
      make(r.photo_back, "Espaldas", "espaldas"),
      make(r.photo_path, "Foto", "unica"),
    ].filter(Boolean) as { label: string; url: string; thumb: string }[];
    return { ...r, photos };
  });
}

export default async function CheckinsPage({
  searchParams,
}: {
  searchParams?: { clienta?: string };
}) {
  const email = await requireMember();
  // `admin` aquí significa «trabaja con las clientas»: CEO y equipo ven lo
  // mismo. Lo que solo es del CEO se mira con `esCeo`.
  const admin = await puedeGestionarClientas(email);
  const esCeo = isAdmin(email);
  const hoy = todayMadrid();

  // Clienta elegida en el buscador (solo la coach). Con una elegida se trae su
  // historial ENTERO y en orden, que es lo que hace falta para comparar
  // sesiones; sin elegir, las últimas cincuenta de todas.
  const elegida = admin && searchParams?.clienta ? normalizeEmail(searchParams.clienta) : "";
  const filtrada = elegida !== "" && isValidEmail(elegida);
  // Correo cuyo historial se enseña de forma cronológica (la clienta o la
  // elegida por la coach). Sirve para los ejercicios y el sueño.
  const quien = admin ? (filtrada ? elegida : "") : email;

  const q = admin
    ? filtrada
      ? `select=*&member_email=eq.${encodeURIComponent(elegida)}&order=created_at.asc`
      : "select=*&order=created_at.desc&limit=50"
    : `select=*&member_email=eq.${encodeURIComponent(email)}&order=created_at.asc`;
  const desde30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  // Desde el inicio de la quincena en curso: son los entrenos que cuentan para
  // ESTA revisión, no los del periodo anterior.
  const desdeQuincena = `${periodoDe(todayMadrid()).inicio}T00:00:00Z`;
  // Medio año de entrenos para el «en qué avanzas más». Más atrás deja de
  // decir nada: un plan de hace un año no se parece al de ahora.
  const desdeEntrenos = new Date(Date.now() - 183 * 86400000).toISOString();
  const coachEmail = adminEmails()[0];

  const [rows, perfil, planEntreno, suenos, seriesEntreno, coachNombre] = await Promise.all([
    sbSelect<CheckIn>("check_ins", q).catch((e) => { console.error("[checkins] error", e); return [] as CheckIn[]; }),
    admin
      ? Promise.resolve(null)
      : sbSelect<{ questionnaire: Record<string, string> | null; hide_weight?: boolean | null }>(
          "profiles", `select=questionnaire,hide_weight&email=eq.${encodeURIComponent(email)}`
        ).then((r) => r[0] ?? null).catch((e) => { console.error("[checkins] perfil", e); return null; }),
    quien
      ? sbSelect<PlanEntreno>("plans", `select=id,type,title,file_path,contenido,contenido_at,estructura,exercises&member_email=eq.${encodeURIComponent(quien)}&type=eq.entrenamiento&order=created_at.desc&limit=1`)
          .then((r) => r[0] ?? null)
          // Si faltan las columnas de la lectura (supabase/planes.sql), se
          // sigue con la lista escrita a mano.
          .catch(() => sbSelect<PlanEntreno>("plans", `select=id,type,title,exercises&member_email=eq.${encodeURIComponent(quien)}&type=eq.entrenamiento&order=created_at.desc&limit=1`)
            .then((r) => r[0] ?? null).catch(() => null))
      : Promise.resolve(null),
    quien
      ? sbSelect<{ sleep: number | null }>("habit_logs", `select=sleep&member_email=eq.${encodeURIComponent(quien)}&day=gte.${desde30}&sleep=not.is.null`)
          .catch(() => [] as { sleep: number | null }[])
      : Promise.resolve([] as { sleep: number | null }[]),
    // Sus entrenos. De los de esta quincena sale el formulario ya relleno —lo
    // que la app le promete al terminar de entrenar— y del historial entero
    // sale en qué ejercicios avanza más.
    quien
      ? sbSelect<SerieGuardada>("workout_sets", `select=ejercicio,serie,peso,reps,created_at&member_email=eq.${encodeURIComponent(quien)}&created_at=gte.${desdeEntrenos}&order=created_at.desc&limit=1500`)
          .catch(() => [] as SerieGuardada[])
      : Promise.resolve([] as SerieGuardada[]),
    coachEmail
      ? sbSelect<{ display_name: string | null }>("profiles", `select=display_name&email=eq.${encodeURIComponent(coachEmail)}`)
          .then((r) => r[0]?.display_name ?? null).catch(() => null)
      : Promise.resolve(null),
  ]);
  const inicialCoach = (coachNombre || "C").trim().charAt(0).toUpperCase();
  const goalWeight = (() => { const g = Number(perfil?.questionnaire?.peso_objetivo); return Number.isFinite(g) && g > 0 ? g : null; })();
  const ocultarPeso = !!perfil?.hide_weight;
  const suenoMedio = suenos.length ? suenos.reduce((a, s) => a + Number(s.sleep ?? 0), 0) / suenos.length : null;

  // Quincena en curso (día 1 o día 15). Para la clienta, si ya subió la suya;
  // para la coach, quién la ha hecho y quién no.
  const periodo = periodoDe(hoy);
  const hechaEstaQuincena = admin
    ? false
    : rows.some((r) => r.created_at.slice(0, 10) >= periodo.inicio);
  const prox = proximaRevision(hoy, hechaEstaQuincena);

  // `pendientes` lleva el correo además del nombre: sin él no se le puede
  // recordar nada.
  let pendientes: SinSubir[] = [];
  let alDia: string[] = [];
  // Nombre de cada clienta, para no enseñarle correos donde puede ir el nombre.
  const nombres = new Map<string, string>();
  let fichas: FichaBusqueda[] = [];
  // Objetivo de la clienta filtrada: es lo que decide qué es mejorar y qué no.
  let objetivo: string | null = null;

  if (admin) {
    try {
      const [profs, hechas, todas, recordatorios] = await Promise.all([
        sbSelect<{ email: string; display_name: string | null; access_revoked: boolean | null; questionnaire: Record<string, string> | null }>(
          "profiles", "select=email,display_name,access_revoked,questionnaire"
        ),
        sbSelect<{ member_email: string }>("check_ins", `select=member_email&created_at=gte.${periodo.inicio}T00:00:00`),
        // Una fila por revisión, solo con correo y fecha: es lo justo para
        // contar cuántas tiene cada una y cuándo fue la última.
        sbSelect<{ member_email: string; created_at: string }>("check_ins", "select=member_email,created_at"),
        // A quién se le ha recordado ya ESTA quincena, para no mandarlo dos
        // veces sin saberlo. Si la tabla falla, se enseña sin la marca.
        sbSelect<{ member_email: string; created_at: string }>(
          "activity_log",
          `select=member_email,created_at&action=eq.recordatorio_revision&created_at=gte.${periodo.inicio}T00:00:00&order=created_at.desc`
        ).catch(() => [] as { member_email: string; created_at: string }[]),
      ]);
      // La primera de cada clienta es la más reciente: vienen ordenadas.
      const ultimoAviso = new Map<string, string>();
      for (const r of recordatorios) if (!ultimoAviso.has(r.member_email)) ultimoAviso.set(r.member_email, r.created_at);
      const yaEstan = new Set(hechas.map((h) => h.member_email));
      const cuenta = new Map<string, { n: number; ultima: string }>();
      for (const c of todas) {
        const prev = cuenta.get(c.member_email);
        if (!prev) cuenta.set(c.member_email, { n: 1, ultima: c.created_at });
        else cuenta.set(c.member_email, { n: prev.n + 1, ultima: c.created_at > prev.ultima ? c.created_at : prev.ultima });
      }
      // Fuera la coach y el equipo: tienen ficha en `profiles` desde que entran
      // una vez, pero no son clientas y no les falta ninguna revisión.
      const soloEllas = await soloClientas(profs, (x) => x.email);
      for (const p of soloEllas) {
        nombres.set(p.email, p.display_name || p.email);
        if (p.email === elegida) objetivo = objetivoDe(p.questionnaire);
        if (p.access_revoked === true) continue;
        if (yaEstan.has(p.email)) alDia.push(p.display_name || p.email);
        else pendientes.push({
          email: p.email,
          nombre: p.display_name || p.email,
          recordada: cuandoSeLeAviso(ultimoAviso.get(p.email)),
        });
        const c = cuenta.get(p.email);
        fichas.push({
          email: p.email,
          nombre: p.display_name || p.email,
          revisiones: c?.n ?? 0,
          ultima: c?.ultima ?? null,
        });
      }
      pendientes.sort((x, y) => x.nombre.localeCompare(y.nombre, "es")); alDia.sort();
      // Primero quien más revisiones tiene: es con quien hay algo que comparar.
      fichas.sort((a, b) => b.revisiones - a.revisiones || a.nombre.localeCompare(b.nombre, "es"));
    } catch (e) { console.error("[checkins] pendientes", e); }
  }

  const nombreElegida = filtrada ? nombres.get(elegida) ?? elegida : "";

  // `rows` de la clienta (o de la elegida) viene de la más vieja a la más
  // nueva. Para enseñarlas se le da la vuelta, pero se guarda el índice
  // cronológico porque cada una se compara con la que tiene DETRÁS en el
  // tiempo, no en pantalla.
  const cronologicas = admin ? (filtrada ? rows : []) : rows;
  const items = await withPhoto(admin ? (filtrada ? [...rows].reverse() : rows) : [...rows].reverse());

  /*
   * La cola de respuesta.
   *
   * En la auditoría de octubre había 15 revisiones esperando respuesta, y no
   * había forma de verlas juntas: estaban repartidas en una lista por fecha
   * entre las ya contestadas. Una mujer que sube tres fotos y un peso y no
   * recibe nada sube la siguiente peor, y la tercera no la sube.
   *
   * Sin filtrar, la coach ve primero lo que le espera, lo más viejo arriba:
   * una revisión de hace nueve días urge más que la de ayer.
   */
  const enCola = admin && !filtrada;
  const porResponder = enCola
    ? items.filter((i) => !i.coach_reply).sort((a, b) => a.created_at.localeCompare(b.created_at))
    : [];
  const yaRespondidas = enCola ? items.filter((i) => i.coach_reply) : items;
  const diasEsperando = (iso: string) =>
    Math.max(0, Math.floor((Date.parse(hoy + "T12:00:00Z") - Date.parse(iso)) / 86400000));
  const posicion = new Map(cronologicas.map((r, i) => [r.id, i]));

  // Entrenamiento: progreso de cada revisión frente a la anterior que tenga
  // ejercicios, y los del plan vigente para el formulario (prerrellenados con
  // la última revisión).
  const entrenoDe = new Map<string, Progreso[]>();
  let ultimoConEjercicios: Ejercicio[] | null = null;
  for (const r of cronologicas) {
    const ej = ejerciciosDe(r.exercises);
    if (ej.length === 0) continue;
    entrenoDe.set(r.id, compararEntreno(ej, ultimoConEjercicios));
    ultimoConEjercicios = ej;
  }
  /*
   * Los ejercicios que podrá apuntar en su revisión.
   *
   * Antes salían SOLO de la lista que la coach escribe a mano al subir el
   * plan. Si no la escribía —y casi nunca se escribe— la clienta se
   * encontraba la revisión sin un solo ejercicio que marcar, aunque su PDF
   * los tuviera todos y la pantalla de «Mi entreno» se los enseñara. Es
   * exactamente lo que le pasaba a una clienta en octubre.
   *
   * Ahora se usa el plan ya leído, que es el mismo que alimenta «Mi entreno»,
   * y la lista a mano queda como respaldo para los planes que no se pueden
   * leer (una foto de una hoja, por ejemplo).
   */
  // Sin esperar por el modelo: si el plan aún no está leído, la lista sale de
  // lo que escribió la coach y la lectura queda encargada para la próxima
  // visita. Ver `leerPlanSinBloquear`.
  const planLeido = planEntreno && !admin
    ? leerPlanSinBloquear({ ...planEntreno, file_path: planEntreno.file_path ?? null })
    : null;
  const delPdf: string[] = planLeido?.estructura?.tipo === "entrenamiento"
    ? planLeido.estructura.dias
        .flatMap((d) => d.ejercicios.map((e) => e.nombre))
        // Fuera estiramientos, calentamiento y cardio: ahí no se apunta un
        // peso, y como la lista se corta a los cuarenta, se comían el sitio
        // de los ejercicios de verdad. Ver `llevaPeso`.
        .filter(llevaPeso)
    : [];
  const aMano = nombresDe(planEntreno?.exercises);
  /*
   * MANDA LO QUE ESCRIBIÓ LA COACH.
   *
   * Si al subir el plan escribió la lista de ejercicios a mano, esa es la
   * buena: la eligió ella, para esta clienta. El PDF entero es el respaldo
   * para cuando no la escribe —que es casi siempre—, y por eso se lee.
   *
   * Antes era al revés y no había forma de corregir a mano una lista mal
   * sacada del papel: ahora escribirla es el arreglo inmediato.
   */
  const nombresPlan = Array.from(new Set(aMano.length > 0 ? aMano : delPdf)).slice(0, 40);
  const previos = new Map((ultimoConEjercicios ?? []).map((e) => [e.name.toLowerCase(), e]));
  // Lo que apuntó entrenando manda sobre lo de la revisión anterior: es de
  // estas semanas y lo escribió con el peso en la mano. La revisión anterior
  // se queda de respaldo para quien no use la pantalla de entreno.
  const deSusEntrenos = ultimaVezPorEjercicio(seriesEntreno.filter((x) => x.created_at >= desdeQuincena));
  const ejerciciosForm: Ejercicio[] = nombresPlan.map((n) => {
    const entrenado = deSusEntrenos.get(claveEjercicio(n));
    const anterior = previos.get(n.toLowerCase());
    return {
      name: n,
      weight: entrenado?.peso ?? anterior?.weight ?? null,
      reps: entrenado?.reps ?? anterior?.reps ?? null,
    };
  });
  /** Cuántos vienen ya puestos de sus entrenos, para decírselo sin mentir. */
  const rellenadosDeEntrenos = nombresPlan.filter((n) => deSusEntrenos.has(claveEjercicio(n))).length;
  const ultimaConEntreno = [...cronologicas].reverse().find((r) => entrenoDe.has(r.id));

  // Peso de la clienta filtrada, para su gráfica.
  const puntosClienta = filtrada
    ? cronologicas.filter((r) => hayNumero(r.weight)).map((r) => ({ date: fmt(r.created_at), weight: Number(r.weight) }))
    : [];

  // «Antes y ahora» de la clienta elegida: la primera foto de cada ángulo
  // frente a la última. Cada ángulo busca las suyas por separado, que no todas
  // empezaron a hacerse las tres el primer día.
  const comparacion = filtrada ? comparacionDeFotos(cronologicas) : { pares: [], soloUna: [], sinNinguna: [] };
  // Por la ruta que no caduca, como las de ellas: la grande se pide al tocar
  // la miniatura, que es justo cuando el enlace firmado ya estaba muerto. El
  // ángulo del par («frente», «perfil», «espaldas») es el mismo nombre que
  // espera la ruta.
  const paresFirmados: ParFirmado[] = comparacion.pares.map((par) => {
    const foto = (t: { revision: string }, w?: number) =>
      `/api/miembros/checkin/foto/${t.revision}?cual=${par.id}${w ? `&w=${w}` : ""}`;
    return {
      id: par.id, nombre: par.nombre, dias: par.dias, peso: par.peso, cintura: par.cintura,
      primera: { fecha: par.primera.fecha, thumb: foto(par.primera, 700), full: foto(par.primera), peso: par.primera.peso },
      ultima: { fecha: par.ultima.fecha, thumb: foto(par.ultima, 700), full: foto(par.ultima), peso: par.ultima.peso },
    };
  });

  // Resumen de progreso (solo clienta). rows viene en orden ascendente.
  const mine = admin ? [] : rows;
  const validWeights = mine.filter((r) => hayNumero(r.weight)).map((r) => Number(r.weight));
  const firstWeight = validWeights.length ? validWeights[0] : null;
  const lastWeight = validWeights.length ? validWeights[validWeights.length - 1] : null;
  // Con una sola revisión no hay cambio que enseñar: la primera y la última son
  // la misma, y salía «· 0,0» como si no hubiera avanzado nada.
  const weightDelta =
    validWeights.length >= 2 && firstWeight != null && lastWeight != null
      ? Math.round((lastWeight - firstWeight) * 10) / 10
      : null;
  const seguidas = admin ? 0 : revisionesSeguidas(mine.map((r) => r.created_at), hoy);
  // Cintura: primera vs última medida registrada (medida estrella del progreso).
  const cinturas = mine.filter((r) => hayNumero(r.waist)).map((r) => ({ date: fmt(r.created_at), value: Number(r.waist) }));
  const firstWaist = cinturas.length ? cinturas[0].value : null;
  const lastWaist = cinturas.length ? cinturas[cinturas.length - 1].value : null;
  const firstWithFront = mine.find((r) => r.photo_front);
  const lastWithFront = [...mine].reverse().find((r) => r.photo_front);
  // Por la ruta que no caduca, como el resto de SUS fotos.
  const fotoDe = (r: CheckIn | undefined, cual: string, w: number) =>
    r ? `/api/miembros/checkin/foto/${r.id}?cual=${cual}&w=${w}` : undefined;
  const beforePhoto = firstWithFront?.photo_front ? fotoDe(firstWithFront, "frente", 700) : undefined;
  const afterPhoto = lastWithFront?.photo_front ? fotoDe(lastWithFront, "frente", 700) : undefined;

  // Sus fotos para el comparador: todas las revisiones que tengan alguna, con
  // su cintura al lado para poder decirle cuántos centímetros van entre las dos.
  // El comparador enseña una foto cada vez: las demás se piden al pasar de
  // una a otra, así que con enlaces de una hora se quedaban en blanco.
  const fotosComparador: FotoRevision[] = admin ? [] : (
    mine
      .filter((r) => r.photo_front || r.photo_side || r.photo_back)
      .map((r) => {
        const frente = r.photo_front ? fotoDe(r, "frente", 700) : undefined;
        const perfil = r.photo_side ? fotoDe(r, "perfil", 700) : undefined;
        const espaldas = r.photo_back ? fotoDe(r, "espaldas", 700) : undefined;
        return {
          fecha: r.created_at,
          etiqueta: fechaCorta(diaDe(r.created_at)),
          frente, perfil, espaldas,
          cintura: hayNumero(r.waist) ? Number(r.waist) : null,
        };
      })
  );

  // En qué avanza más y en qué menos, de sus entrenos.
  const avances = admin ? [] : avancePorEjercicio(seriesEntreno).slice(0, 6);

  return (
    <>
      <AppShell admin={admin} ceo={esCeo} />
      <main className="app-main relative min-h-screen">
        <div className={`${admin ? "container-wide" : "container-content"} relative z-10 py-6 lg:py-12`}>
          <div className="flex items-center justify-between gap-4 mb-5 flex-wrap">
            <h1 className="page-title">
              {admin ? (filtrada ? nombreElegida : "Revisiones") : "Mis revisiones"}
            </h1>
            {admin && filtrada && (
              <Link href="/miembros/checkins" className="btn-outline text-sm px-5 py-2.5">← Todas</Link>
            )}
          </div>

          {/* Estado de la quincena en curso. A la clienta le dice si le falta la
              suya; a la coach, quién la ha hecho y quién no. */}
          {admin && filtrada ? null : admin ? (
            <div className="card-dark p-5 !transform-none mb-8">
              <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
                <h2 className="font-semibold text-ink">Revisión del {periodo.etiqueta}</h2>
                <span className={`text-xs font-semibold px-3 py-1 rounded-full ${pendientes.length === 0 ? "bg-success-soft text-success" : "bg-warn-soft text-warn"}`}>
                  {alDia.length} de {alDia.length + pendientes.length} hechas
                </span>
              </div>
              <p className="text-xs text-ink-subtle mb-3">{NORMA}</p>
              {pendientes.length === 0 ? (
                <p className="text-sm text-success">Todas al día</p>
              ) : (
                <RecordarRevision pendientes={pendientes} />
              )}
              {alDia.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-1.5">Hechas ({alDia.length})</p>
                  <p className="text-sm text-ink-muted">{alDia.join(" · ")}</p>
                </>
              )}
            </div>
          ) : (
            <div className="bg-surface rounded-[14px] px-4 py-3 mb-5 flex items-start gap-3">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={hechaEstaQuincena ? "rgb(var(--c-success))" : "rgb(var(--c-warn))"} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 mt-0.5" aria-hidden="true">
                {hechaEstaQuincena ? <path d="M20 6L9 17l-5-5" /> : <><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>}
              </svg>
              <div className="min-w-0">
                <p className="text-[17px] font-semibold text-ink leading-snug">
                  {hechaEstaQuincena ? `Revisión del ${periodo.etiqueta} hecha` : `Tu revisión del ${periodo.etiqueta}`}
                </p>
                <p className="text-[15px] text-ink-muted mt-0.5">
                  {hechaEstaQuincena
                    ? `Tu coach te responde en menos de 48 h. La siguiente revisión, el ${fechaCorta(prox.fecha)}, aunque puedes subir otra cuando quieras.`
                    : periodo.dia === 0
                      ? "Hoy toca. Peso, medidas y tres fotos: frente, perfil y espaldas."
                      : `Sigue sin subir. Súbela igual aunque se te haya pasado el día: peso, medidas y tres fotos.`}
                </p>
              </div>
            </div>
          )}

          {/* Sus fotos, lo primero: es lo que de verdad enseña el cambio */}
          {!admin && fotosComparador.length >= 2 && (
            <div className="mb-5">
              <span className="group-label">Antes y ahora</span>
              <Comparador fotos={fotosComparador} />
            </div>
          )}

          {/* En qué avanza, de sus entrenos */}
          {!admin && avances.length > 0 && (
            <div className="mb-5">
              <span className="group-label">Dónde más avanzas</span>
              <div className="bg-surface rounded-[14px] p-4 flex flex-col gap-3">
                {avances.map((a) => {
                  const ancho = Math.max(4, Math.min(100, Math.abs(a.pct) * 2.5));
                  const sube = a.pct > 0;
                  return (
                    <div key={a.nombre} className="flex items-center gap-3">
                      <span className="w-[104px] shrink-0 text-[15px] text-ink truncate">{a.nombre}</span>
                      <span className="flex-1 h-[6px] rounded-full bg-page overflow-hidden">
                        <span className="block h-[6px] rounded-full"
                          style={{ width: `${ancho}%`, background: sube ? "rgb(var(--c-accent))" : "rgb(var(--c-warn))" }} />
                      </span>
                      <span className={`text-[13px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                        sube ? "bg-success-soft text-success" : a.pct === 0 ? "bg-page text-ink-muted" : "bg-warn-soft text-warn"}`}>
                        {textoAvance(a.pct)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <p className="group-foot">
                Comparando tu mejor serie de cada día, desde la primera vez que lo hiciste. Cuenta el peso y las repeticiones, no solo los kilos.
              </p>
            </div>
          )}

          {!admin && (
            <div className="flex flex-col gap-5 mb-5">
              <ProgressSummary
                total={mine.length}
                seguidas={seguidas}
                firstWeight={firstWeight}
                lastWeight={lastWeight}
                weightDelta={weightDelta}
                goalWeight={goalWeight}
                firstWaist={firstWaist}
                lastWaist={lastWaist}
                sueno={suenoMedio}
                cinturas={cinturas}
                ocultarPeso={ocultarPeso}
                beforePhoto={beforePhoto}
                afterPhoto={afterPhoto}
                beforeDate={firstWithFront ? fmt(firstWithFront.created_at) : undefined}
                afterDate={lastWithFront ? fmt(lastWithFront.created_at) : undefined}
              />
              {ultimaConEntreno && (
                <Grupo label="Tu entrenamiento" foot="Comparado con tu revisión anterior por el peso que mueves y las repeticiones que haces.">
                  <EntrenoProgreso progreso={entrenoDe.get(ultimaConEntreno.id) ?? []} />
                </Grupo>
              )}
              {nombresPlan.length === 0 && mine.length === 0 && (
                <p className="text-[13px] text-ink-muted px-4">Cuando tu coach suba tu plan de entrenamiento con sus ejercicios, aquí apuntarás tus pesos y repeticiones en cada revisión.</p>
              )}
              <CheckinForm plegado={mine.length > 0} ejercicios={ejerciciosForm} deEntrenos={rellenadosDeEntrenos} />
            </div>
          )}

          {admin && !filtrada && fichas.length > 0 && <CheckinsBuscador fichas={fichas} />}

          {admin && filtrada && (
            <div className="card-dark p-6 !transform-none mb-6">
              <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                <div className="min-w-0">
                  <h2 className="font-semibold text-ink truncate">{nombreElegida}</h2>
                  <p className="text-xs text-ink-subtle">
                    {cronologicas.length} {cronologicas.length === 1 ? "revisión" : "revisiones"}
                    {objetivo ? ` · objetivo: ${objetivo}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Link href={`/miembros/clientas/${encodeURIComponent(elegida)}`} className="btn-outline text-xs px-4 py-2">
                    Ver su ficha
                  </Link>
                  <Link href="/miembros/checkins" className="btn-outline text-xs px-4 py-2">
                    Quitar filtro
                  </Link>
                </div>
              </div>

              {/* Las fotos primero: es lo que de verdad enseña el cambio. */}
              <div className="mb-5">
                <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-2">
                  Antes y ahora · su primera foto frente a la última
                </p>
                <FotosAntesYAhora pares={paresFirmados} soloUna={comparacion.soloUna} sinNinguna={comparacion.sinNinguna} />
              </div>

              {puntosClienta.length >= 2 && (
                <div className="mb-5">
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-2">Peso</p>
                  <WeightChart points={puntosClienta} />
                </div>
              )}

              {/* Desde la primera hasta la última: el balance de todo el servicio. */}
              {cronologicas.length >= 2 && (
                <div>
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-2">
                    Desde su primera revisión ({fmt(cronologicas[0].created_at)})
                  </p>
                  <ComparativaRevision
                    cambios={comparar(
                      cronologicas[cronologicas.length - 1] as unknown as Record<string, unknown>,
                      cronologicas[0] as unknown as Record<string, unknown>
                    )}
                    etiquetaReferencia="la primera"
                  />
                </div>
              )}

              {ultimaConEntreno && (
                <div className="mt-5">
                  <p className="text-xs font-semibold text-ink-subtle uppercase tracking-wide mb-2">
                    Entrenamiento · última revisión frente a la anterior
                  </p>
                  <div className="rounded-xl bg-page">
                    <EntrenoProgreso progreso={entrenoDe.get(ultimaConEntreno.id) ?? []} />
                  </div>
                </div>
              )}

              <p className="text-[11px] text-ink-subtle mt-3">
                Azul lo que baja, rojo lo que sube, gris lo que se queda igual. Siempre.
              </p>
            </div>
          )}

          {!admin && items.length > 0 && <span className="group-label">Anteriores</span>}

          {enCola && porResponder.length > 0 && (
            <div className="flex items-baseline justify-between gap-3 flex-wrap mb-2">
              <span className="group-label !mb-0">Por responder ({porResponder.length})</span>
              <span className="text-[13px] text-ink-muted">
                Lo más antiguo arriba. Subió y está esperando.
              </span>
            </div>
          )}

          <div className="flex flex-col gap-3">
            {items.length === 0 ? (
              <p className="text-[15px] text-ink-muted px-4">{admin ? "Aún no hay revisiones." : "Tu primera revisión aparecerá aquí."}</p>
            ) : (
              [...porResponder, ...yaRespondidas].map((it) => (
                <div key={it.id}
                  className={`${admin ? "card-dark !p-4 !transform-none" : "bg-surface rounded-[14px] p-4"} ${
                    enCola && !it.coach_reply ? "ring-2 ring-warn/30" : ""
                  }`}>
                  <div className="flex items-center justify-between gap-3 flex-wrap mb-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {admin && !filtrada && (
                        <Link href={`/miembros/checkins?clienta=${encodeURIComponent(it.member_email)}`}
                          className="min-h-[40px] inline-flex items-center text-sm font-semibold text-ink hover:text-brand">
                          {nombres.get(it.member_email) ?? it.member_email}
                        </Link>
                      )}
                      {admin && filtrada && (
                        <span className="text-xs font-semibold text-ink-subtle">
                          Revisión {(posicion.get(it.id) ?? 0) + 1} de {cronologicas.length}
                        </span>
                      )}
                      {!admin && <span className="text-[17px] font-semibold text-ink">{fechaLarga(it.created_at)}</span>}
                      {it.weight != null && (admin || !ocultarPeso) && (
                        <span className={admin ? "text-sm font-semibold text-brand" : "text-[15px] text-ink-muted"}>{kilos(it.weight)}</span>
                      )}
                      {it.rating != null && (
                        <Estrellas n={it.rating}
                          titulo={it.rating <= 2 ? "Poco contenta: míralo" : undefined} />
                      )}
                    </div>
                    <span className="text-[13px] text-ink-muted flex items-center gap-2">
                      {enCola && !it.coach_reply && (
                        <span className={`text-[12px] font-semibold px-2 py-0.5 rounded-full ${
                          diasEsperando(it.created_at) >= 2 ? "bg-warn-soft text-warn" : "bg-surface-2 text-ink-muted"
                        }`}>
                          {diasEsperando(it.created_at) === 0
                            ? "hoy"
                            : diasEsperando(it.created_at) === 1
                              ? "espera 1 día"
                              : `espera ${diasEsperando(it.created_at)} días`}
                        </span>
                      )}
                      {admin ? fmt(it.created_at) : ""}
                    </span>
                  </div>
                  {it.note && <p className="text-[15px] text-ink-muted whitespace-pre-wrap mb-3">{it.note}</p>}
                  {resumenQuincena(it) && (
                    <p className="text-[14px] text-ink-muted bg-page rounded-[10px] px-3 py-2 mb-3">
                      {resumenQuincena(it)}
                    </p>
                  )}
                  {admin && filtrada && (
                    <ComparativaRevision
                      cambios={comparar(
                        it as unknown as Record<string, unknown>,
                        (posicion.get(it.id) ?? 0) > 0
                          ? (cronologicas[(posicion.get(it.id) ?? 0) - 1] as unknown as Record<string, unknown>)
                          : null
                      )}
                      etiquetaReferencia="la anterior"
                    />
                  )}
                  {!(admin && filtrada) && MEASURE_LABELS.some((m) => it[m.key] != null) && (
                    <p className="text-[15px] text-ink-muted mb-3">
                      {MEASURE_LABELS.filter((m) => it[m.key] != null).map((m) => `${m.label} ${it[m.key] as number}`).join(" · ")} cm
                    </p>
                  )}
                  {admin && filtrada && entrenoDe.has(it.id) && (
                    <div className="rounded-xl bg-page mb-3"><EntrenoProgreso progreso={entrenoDe.get(it.id) ?? []} compacto /></div>
                  )}
                  {!admin && entrenoDe.has(it.id) && (
                    <details className="mb-3 group">
                      <summary className="text-[15px] text-brand cursor-pointer list-none min-h-[40px] inline-flex items-center [&::-webkit-details-marker]:hidden">Entrenamiento de esta revisión</summary>
                      <div className="rounded-xl bg-page mt-2"><EntrenoProgreso progreso={entrenoDe.get(it.id) ?? []} compacto /></div>
                    </details>
                  )}
                  {it.photos.length > 0 && (
                    <>
                      <PhotoLightbox photos={it.photos} />
                      {!admin && <div className="mt-1"><Privado>Solo tú y tu coach veis estas fotos.</Privado></div>}
                    </>
                  )}
                  {it.coach_reply ? (
                    admin ? (
                      <div className="mt-3 rounded-lg bg-brand-soft px-4 py-3">
                        <p className="text-xs font-semibold text-brand mb-1">Tu respuesta</p>
                        <p className="text-sm text-ink whitespace-pre-wrap">{it.coach_reply}</p>
                      </div>
                    ) : (
                      <div className="mt-2 -mx-4 border-t border-line"><NotaCoach texto={it.coach_reply} inicial={inicialCoach} fecha={it.coach_reply_at ? fechaLarga(it.coach_reply_at) : undefined} /></div>
                    )
                  ) : (
                    admin && <AdminCheckinReply id={it.id} />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </main>
    </>
  );
}
