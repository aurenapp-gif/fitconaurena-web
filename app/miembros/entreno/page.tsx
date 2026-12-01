import type { Metadata } from "next";
import { cookies } from "next/headers";
import AppShell from "@/components/AppShell";
import Entreno from "@/components/Entreno";
import { requireMember } from "@/lib/guard";
import { isAdmin } from "@/lib/members";
import { sbSelect } from "@/lib/supabase";
import { leerPlanSinBloquear } from "@/lib/planes";
import { claveEjercicio, ultimaVezPorEjercicio, type SerieGuardada, type UltimaVez } from "@/lib/entrenos";
import { nombresDe } from "@/lib/entreno";
import type { DiaEntrenamiento } from "@/lib/plan-estructura";
import { COOKIE_PLAN_ENTRENO, MAX_PLANES_ENTRENO, elegirPlan, nombrePlan, ordenSelector, type PlanResumen } from "@/lib/entreno-planes";

export const metadata: Metadata = { title: "Entreno", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type Plan = {
  id: string; type: string; title: string | null; file_path: string | null;
  contenido?: string | null; contenido_at?: string | null; estructura?: unknown; created_at: string; exercises?: unknown;
};
type Sesion = { id: string; plan_id?: string | null; dia: string | null; started_at: string; finished_at: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Si el plan no se ha podido leer entero, todavía puede haber una lista de
 * ejercicios escrita a mano por la coach al subirlo. Es peor que el plan
 * leído —no trae series ni descansos— pero es mejor que nada: ella puede
 * apuntar sus pesos igual.
 */
function diasDeRespaldo(exercises: unknown): DiaEntrenamiento[] {
  const nombres = nombresDe(exercises);
  if (!nombres.length) return [];
  return [{
    nombre: "Tu entreno",
    foco: null,
    ejercicios: nombres.map((nombre) => ({ nombre, series: null, repeticiones: null, descanso: null, nota: null })),
  }];
}

export default async function EntrenoPage({ searchParams }: { searchParams?: { plan?: string } }) {
  const email = await requireMember();
  const admin = isAdmin(email);
  const e = encodeURIComponent(email);

  const [planes, series, abiertas] = await Promise.all([
    // Todos sus planes de entrenamiento (Fase 1, Fase 2…), solo lo justo para
    // el selector. El contenido se lee después, solo del que se abre.
    sbSelect<PlanResumen>("plans", `select=id,title,created_at&member_email=eq.${e}&type=eq.entrenamiento&order=created_at.desc&limit=${MAX_PLANES_ENTRENO}`)
      .catch(() => [] as PlanResumen[]),
    // Solo las suyas, y solo lo reciente: para «la última vez» no hace falta
    // el historial entero.
    sbSelect<SerieGuardada & { session_id: string }>(
      "workout_sets",
      `select=session_id,ejercicio,serie,peso,reps,created_at&member_email=eq.${e}&order=created_at.desc&limit=600`
    ).catch(() => [] as (SerieGuardada & { session_id: string })[]),
    sbSelect<Sesion>(
      "workout_sessions",
      // Más de una: desde que puede cambiar de plan a media sesión, puede
      // tener una abierta en cada fase. Con limit=1 solo se veía la última y
      // lo apuntado en la otra parecía haberse perdido.
      `select=id,plan_id,dia,started_at,finished_at&member_email=eq.${e}&finished_at=is.null&order=started_at.desc&limit=${MAX_PLANES_ENTRENO}`
    ).catch(() => [] as Sesion[]),
  ]);

  // Una sesión abierta de hace más de ocho horas es una que se dejó sin cerrar,
  // no un entreno en marcha: no se le ofrece continuarla.
  const frescas = abiertas.filter((a) => Date.now() - new Date(a.started_at).getTime() < 8 * 3600_000);

  const pedido = searchParams?.plan && UUID.test(searchParams.plan) ? searchParams.plan : null;
  const recordado = cookies().get(COOKIE_PLAN_ENTRENO)?.value ?? null;
  const elegido = elegirPlan(planes, { sesion: frescas[0]?.plan_id ?? null, pedido, recordado });

  // De las abiertas, la de ESTE plan; si no hay, la más reciente (que es la
  // que se le ofrecerá como «a medias en otra fase»).
  const enMarcha = (elegido && frescas.find((a) => a.plan_id === elegido.id)) || frescas[0] || null;

  // El plan elegido, entero. Va filtrado también por su email: un id de otra
  // clienta en la URL no devuelve nada.
  const plan = elegido
    ? (await sbSelect<Plan>("plans", `select=id,type,title,file_path,contenido,contenido_at,estructura,created_at,exercises&id=eq.${elegido.id}&member_email=eq.${e}&limit=1`)
        // Las columnas de la lectura pueden no existir todavía (falta ejecutar
        // supabase/planes.sql). Sin ellas se sigue, con la lista de respaldo.
        .catch(() => sbSelect<Plan>("plans", `select=id,type,title,file_path,created_at,exercises&id=eq.${elegido.id}&member_email=eq.${e}&limit=1`)
          .catch(() => [] as Plan[])))[0] ?? null
    : null;
  // Sin esperar: si el plan aún no está leído, abajo se tira de la lista que
  // escribió la coach. Ver `leerPlanSinBloquear`.
  const leido = plan ? leerPlanSinBloquear(plan) : null;

  let dias: DiaEntrenamiento[] = [];
  if (leido?.estructura && leido.estructura.tipo === "entrenamiento") dias = leido.estructura.dias;
  else if (plan) dias = diasDeRespaldo(plan.exercises);

  // La sesión a medias es DE SU PLAN, no de la pantalla. Si la dejó abierta en
  // Fase 1 y ahora abre Fase 2, Fase 2 no está a medias: empieza de cero, y al
  // volver a Fase 1 sigue donde lo dejó. Las sesiones viejas sin plan apuntado
  // valen para cualquiera, que es como se comportaban hasta ahora.
  const suya = enMarcha && plan && (enMarcha.plan_id == null || enMarcha.plan_id === plan.id) ? enMarcha : null;
  // Si la dejó a medias en OTRO plan, se le dice y se le ofrece volver, en vez
  // de que se pregunte dónde han ido sus series.
  const otroPlan = enMarcha && !suya && enMarcha.plan_id
    ? planes.find((x) => x.id === enMarcha.plan_id) ?? null
    : null;
  const otroEntreno = otroPlan ? { id: otroPlan.id, nombre: nombrePlan(otroPlan) } : null;

  const ultima = ultimaVezPorEjercicio(series, suya?.id ?? null);
  // El mapa no cruza el límite servidor→navegador, así que se manda como lista
  // indexada por la misma clave que usa el servidor.
  const ultimaLista: { clave: string; datos: UltimaVez }[] = [];
  for (const d of dias) {
    for (const ej of d.ejercicios) {
      const k = claveEjercicio(ej.nombre);
      const u = ultima.get(k);
      if (u && !ultimaLista.some((x) => x.clave === k)) ultimaLista.push({ clave: k, datos: u });
    }
  }

  // Las series ya apuntadas en el entreno de hoy, para poder retomarlo.
  const deHoy = suya
    ? series.filter((s) => s.session_id === suya.id).map((s) => ({ ejercicio: s.ejercicio, serie: s.serie, peso: s.peso, reps: s.reps }))
    : [];

  return (
    <>
      <AppShell admin={admin} />
      <main className="app-main relative min-h-screen">
        <div className="container-content relative z-10 py-6 lg:py-12">
          <Entreno
            // Al cambiar de plan, el componente empieza de cero (día, ejercicio abierto…).
            key={plan?.id ?? "sin-plan"}
            dias={dias}
            planId={plan?.id ?? null}
            planTitulo={plan?.title?.trim() || null}
            planes={ordenSelector(planes).map((p) => ({ id: p.id, nombre: nombrePlan(p) }))}
            sinPlan={!plan}
            ultimaVez={ultimaLista}
            sesionAbierta={suya ? { id: suya.id, dia: suya.dia, desde: suya.started_at } : null}
            otroEntreno={otroEntreno}
            seriesDeHoy={deHoy}
          />
        </div>
      </main>
    </>
  );
}
