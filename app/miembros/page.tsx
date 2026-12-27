import Link from "next/link";
import type { Metadata } from "next";
import AppShell from "@/components/AppShell";
import CallCountdown from "@/components/CallCountdown";
import { Barra, Fila, FilaAccion, Grupo, NotaCoach } from "@/components/Grupo";
import { adminEmails, isAdmin } from "@/lib/members";
import { requireMember } from "@/lib/guard";
import { cuestionarioPendiente, respuestasQueFaltan, type Questionnaire } from "@/lib/profile";
import { progresoDeFases, type Fase } from "@/lib/estrategia";
import { vistoOnboarding } from "@/lib/onboarding";
import { videosDelOnboarding } from "@/lib/onboarding-datos";
import { veAfiliados } from "@/lib/afiliados";
import TarjetaRecomienda from "@/components/TarjetaRecomienda";
import { nombreDelEquipo, puedeGestionarClientas } from "@/lib/equipo";
import FaseDeLaClienta from "@/components/FaseDeLaClienta";
import { isMissingTable, sbSelect, sbSignedUrl } from "@/lib/supabase";
import { periodoDe, proximaRevision, todayMadrid } from "@/lib/revisiones";
import { diaDe, fechaCorta, renovacionAlimentacion, renovacionEntrenamiento } from "@/lib/renovaciones";
import { miles } from "@/lib/suplementos";
import { LITROS_POR_VASO, litrosDeVasos, rachaDias, semanaDe, textoLitros } from "@/lib/habitos";
import ApuntarHoy from "@/components/ApuntarHoy";
import { enlaceSala } from "@/lib/ajustes";
import { lecturaGuardada } from "@/lib/planes";
import { claveComida, comidasDeHoy, momentoDe, resumenComida } from "@/lib/dia";
import ComidasDelDia, { type FilaComida } from "@/components/ComidasDelDia";

export const metadata: Metadata = {
  title: "Área de miembros",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

type Profile = {
  display_name: string | null;
  photo_path: string | null;
  questionnaire: Questionnaire | null;
  questionnaire_completed_at: string | null;
  strategy_phase?: number | null;
  steps_target?: number | null;
  water_target_l?: number | null;
};
type Plan = { id: string; type: "nutricion" | "entrenamiento"; title: string | null; note: string | null; created_at: string; semanas?: number | null; contenido?: string | null; contenido_at?: string | null; estructura?: unknown };
type Revision = { created_at: string; coach_reply: string | null; coach_reply_at: string | null };
type Habito = { day: string; steps: number | null; water: number | null; sleep?: number | null; cycle_day?: number | null; energy?: number | null; trained?: boolean | null };

/** «Viernes, 4 de septiembre», en horario de Madrid. */
function hoyLargo(): string {
  const s = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return s.charAt(0).toUpperCase() + s.slice(1);
}
const fechaCortaDe = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long", timeZone: "Europe/Madrid" });

/** Anillo con los días apuntados de la semana. */
function Anillo({ hechos, total }: { hechos: number; total: number }) {
  const r = 18, c = 2 * Math.PI * r;
  const pct = total ? hechos / total : 0;
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true" className="shrink-0">
      <circle cx="22" cy="22" r={r} fill="none" stroke="rgb(var(--c-warn) / 0.22)" strokeWidth="5" />
      <circle cx="22" cy="22" r={r} fill="none" stroke="rgb(var(--c-warn))" strokeWidth="5" strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)} transform="rotate(-90 22 22)" />
      <text x="22" y="26" textAnchor="middle" fontSize="12" fontWeight="700" fill="rgb(var(--c-warn))">{hechos}/{total}</text>
    </svg>
  );
}

export default async function MiembrosPage() {
  const email = await requireMember();
  // `admin` = trabaja con las clientas (CEO o equipo); su inicio es el atajo a
  // su trabajo, no la pantalla de una clienta.
  const admin = await puedeGestionarClientas(email);
  const esCeo = isAdmin(email);
  const hoy = todayMadrid();
  const periodo = periodoDe(hoy);
  const e = encodeURIComponent(email);
  const desde = new Date(Date.now() - 40 * 86400000).toISOString().slice(0, 10);
  const coachEmail = adminEmails()[0];
  const sala = await enlaceSala();

  // Todo lo de la clienta en una sola ida y vuelta. Cada consulta falla por su
  // cuenta: un fallo en una no deja la pantalla en blanco.
  const [profile, planes, revision, habitos, pendingDocs, coach, fases, comidasHechas] = await Promise.all([
    sbSelect<Profile>("profiles", `select=display_name,photo_path,questionnaire,questionnaire_completed_at,steps_target,water_target_l,strategy_phase&email=eq.${e}`)
      .then((r) => r[0] ?? null)
      .catch((err) => { console.error("[inicio] profile", err); return null; }),
    admin
      ? Promise.resolve([] as Plan[])
      : sbSelect<Plan>("plans", `select=id,type,title,note,created_at,semanas,contenido,contenido_at,estructura&member_email=eq.${e}&order=created_at.desc&limit=40`)
          // `semanas` puede no existir todavía (falta supabase/planes.sql).
          .catch(() => sbSelect<Plan>("plans", `select=id,type,title,note,created_at&member_email=eq.${e}&order=created_at.desc&limit=40`))
          .catch((err) => { console.error("[inicio] plans", err); return [] as Plan[]; }),
    admin
      ? Promise.resolve(null as Revision | null)
      : sbSelect<Revision>("check_ins", `select=created_at,coach_reply,coach_reply_at&member_email=eq.${e}&order=created_at.desc&limit=1`)
          .then((r) => r[0] ?? null)
          .catch((err) => { console.error("[inicio] check_ins", err); return null; }),
    admin
      ? Promise.resolve([] as Habito[])
      : sbSelect<Habito>("habit_logs", `select=*&member_email=eq.${e}&day=gte.${desde}&order=day.asc`)
          .catch((err) => { console.error("[inicio] habits", err); return [] as Habito[]; }),
    // Las clientas exentas (las de antes) no quedan bloqueadas, así que si la
    // coach les asigna un contrato hay que avisarlas aquí de forma visible.
    admin
      ? Promise.resolve(0)
      : sbSelect<{ id: string }>("contract_assignments", `select=id&member_email=eq.${e}&status=eq.pendiente`)
          .then((r) => r.length).catch(() => 0),
    coachEmail
      ? sbSelect<{ display_name: string | null }>("profiles", `select=display_name&email=eq.${encodeURIComponent(coachEmail)}`)
          .then((r) => r[0]?.display_name ?? null).catch(() => null)
      : Promise.resolve(null),
    // Su mapa de fases. Si la tabla aún no existe (falta supabase/estrategia.sql)
    // se queda vacío y no se enseña nada: es cosa de la coach, no suya.
    admin
      ? Promise.resolve([] as Fase[])
      : sbSelect<Fase>("strategy_phases", `select=posicion,titulo,detalle&member_email=eq.${e}&order=posicion.asc`)
          .catch(() => [] as Fase[]),
    // Lo que ya ha marcado hoy. Si la tabla todavía no existe (falta ejecutar
    // supabase/dia.sql) se devuelve null, y el día se enseña SIN los tics: un
    // botón que falla al tocarlo es peor que no tenerlo.
    admin
      ? Promise.resolve([] as { comida: string }[])
      : sbSelect<{ comida: string }>("meal_logs", `select=comida&member_email=eq.${e}&day=eq.${hoy}`)
          .catch((err) => (isMissingTable(err) ? null : ([] as { comida: string }[]))),
  ]);

  // Al equipo se le saluda por su nombre, que está en su ficha de equipo y no
  // en `profiles`: no son clientas y no tienen perfil de clienta.
  const name = profile?.display_name || (await nombreDelEquipo(email)) || email.split("@")[0];
  const photoUrl = profile?.photo_path ? await sbSignedUrl("perfil", profile.photo_path, 3600).catch(() => undefined) : undefined;
  const inicialCoach = (coach || "C").trim().charAt(0).toUpperCase();

  // ---- Constancia ----------------------------------------------------------
  const dias = new Set(habitos.map((h) => h.day));
  const semana = semanaDe(hoy, dias);
  const hechosSemana = semana.filter((d) => d.done).length;
  const racha = rachaDias(dias, hoy);
  const hoyApuntado = dias.has(hoy);
  const constancia = racha >= 2
    ? { t: `Llevas ${racha} días seguidos cuidándote`, s: hechosSemana >= 4 ? `${hechosSemana} de 7 esta semana. Vas muy bien.` : `${hechosSemana} de 7 esta semana. Sigue así.` }
    : hoyApuntado
      ? { t: "Hoy ya has apuntado tu día", s: "Mañana, otra vez. Así se hace la constancia." }
      : hechosSemana > 0
        ? { t: "Apunta tu día en un minuto", s: `Llevas ${hechosSemana} de 7 esta semana.` }
        : { t: "Apunta tu día en un minuto", s: "Agua, pasos, sueño y si has entrenado. Es lo que te hace constante." };

  // ---- Lo de hoy -----------------------------------------------------------
  const hechaEstaQuincena = !!revision && diaDe(revision.created_at) >= periodo.inicio;
  const prox = proximaRevision(hoy, hechaEstaQuincena);
  const deHoy = habitos.find((h) => h.day === hoy) ?? null;
  const pasosHoy = deHoy?.steps ?? null;
  const pasosObjetivo = profile?.steps_target ?? null;
  // El agua es lo que más veces toca al día; faltaba en el inicio y estaban
  // los pasos, que se apuntan una vez.
  const vasosHoy = deHoy?.water ?? null;
  const aguaObjetivo = profile?.water_target_l ?? null;

  // ---- Planes vigentes -----------------------------------------------------
  const nut = planes.find((p) => p.type === "nutricion") ?? null;
  // Solo saca de la base lo que se leyó en su día. Los planes nuevos ya no se
  // leen, así que aquí vendrá `null` y el bloque de «hoy toca» no sale: ella
  // abre su plan y lo mira.
  const leidoNut = nut ? lecturaGuardada({ id: nut.id, type: "nutricion", file_path: null, contenido: nut.contenido, contenido_at: nut.contenido_at, estructura: nut.estructura }) : null;
  const hoyComidas = comidasDeHoy(leidoNut?.estructura?.tipo === "nutricion" ? leidoNut.estructura : null, hoy);
  const puedeMarcar = comidasHechas !== null;
  const marcadas = new Set((comidasHechas ?? []).map((m) => m.comida));
  const filasComida: FilaComida[] = (hoyComidas?.comidas ?? []).map((c) => ({
    clave: claveComida(c.nombre),
    nombre: c.nombre,
    momento: momentoDe(c),
    resumen: resumenComida(c),
    hecha: marcadas.has(claveComida(c.nombre)),
  }));
  const ent = planes.find((p) => p.type === "entrenamiento") ?? null;
  const renNut = renovacionAlimentacion(nut ? diaDe(nut.created_at) : null, hoy);
  const renEnt = renovacionEntrenamiento(ent ? diaDe(ent.created_at) : null, hoy, ent?.semanas ?? null);

  // ---- De tu coach: lo último que le ha escrito ----------------------------
  const notaCoach = revision?.coach_reply
    ? { texto: revision.coach_reply, fecha: fechaCortaDe(revision.coach_reply_at ?? revision.created_at), href: "/miembros/checkins" }
    : (nut?.note || ent?.note)
      ? { texto: (nut?.note || ent?.note) as string, fecha: fechaCortaDe((nut?.note ? nut : ent)!.created_at), href: "/miembros/perfil" }
      : null;

  // ---- Onboarding ----------------------------------------------------------
  //
  // Donde antes había una lista de deberes que se iba tachando sola —sube la
  // foto, rellena el cuestionario, haz la revisión— ahora hay tres vídeos. La
  // lista le decía lo que le faltaba; los vídeos le explican qué va a hacer y
  // por qué, que es lo que de verdad no sabe el primer día.
  //
  // Desaparece cuando los ha visto los tres, igual que desaparecía la lista.
  // El cuestionario es lo primero que necesita su coach para prepararle el
  // plan, así que si falta se avisa en la portada: dentro del perfil vive en
  // una pestaña, y una pestaña no se ve si no se busca.
  const faltaCuestionario = !admin && cuestionarioPendiente(profile);

  // Y si lo entregó pero le quedan huecos, también se le dice, aparte y con
  // otro tono: no es un deber pendiente, es que su pauta sale mejor con eso.
  //
  // Nunca los dos avisos a la vez: a quien todavía no lo ha entregado se le
  // pide el cuestionario entero, no un recuento de casillas.
  const huecosPerfil = faltaCuestionario || admin ? [] : respuestasQueFaltan(profile?.questionnaire);

  // Su recorrido. `null` mientras la coach no haya escrito las fases o no haya
  // marcado por cuál va: media estrategia a medio escribir no ayuda a nadie.
  const recorrido = admin ? null : progresoDeFases(fases, profile?.strategy_phase);

  // El programa de recomendación, mientras no esté encendido, no existe para
  // ellas: ni en el menú ni en el inicio.
  const afiliadosOn = await veAfiliados(email);

  const videos = await videosDelOnboarding();
  const vistos = videos.length
    ? new Set(
        (await sbSelect<{ detail: string | null }>(
          "activity_log",
          `select=detail&member_email=eq.${e}&action=eq.onboarding_visto`
        ).catch(() => [])).map((r) => r.detail).filter((d): d is string => !!d)
      )
    : new Set<string>();
  const porVer = videos.filter((v) => !vistoOnboarding(v, vistos)).length;
  const showOnboarding = !admin && videos.length > 0 && porVer > 0;

  // Una sola acción principal. Lo más urgente primero: la revisión que falta;
  // si está, apuntar el día; si también, mirar cómo va.
  const accion = prox.pendiente
    ? { href: "/miembros/checkins", label: "Subir mi revisión" }
    : !hoyApuntado
      ? { href: "/miembros/perfil?tab=habitos", label: "Apuntar mi día" }
      : { href: "/miembros/checkins", label: "Ver cómo voy" };

  const cabecera = (
    <div className="flex items-end justify-between gap-3 mb-5">
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-ink-muted uppercase tracking-wide">{hoyLargo()}</p>
        <h1 className="page-title truncate">Hola, {name}</h1>
      </div>
      <Link href="/miembros/perfil" aria-label="Mi perfil" className="w-10 h-10 mb-1 rounded-full overflow-hidden bg-warn-soft flex items-center justify-center shrink-0">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="w-full h-full object-cover" />
        ) : (
          <span className="text-[15px] font-semibold text-warn">{name.charAt(0).toUpperCase()}</span>
        )}
      </Link>
    </div>
  );

  // ---- La coach: su inicio es un atajo a su trabajo ------------------------
  if (admin) {
    return (
      <>
        <AppShell admin ceo={esCeo} />
        <main className="app-main relative min-h-screen">
          <div className="container-content relative z-10 py-6 lg:py-12">
            {cabecera}
            <Grupo label="Tu trabajo">
              {esCeo && <Fila href="/miembros/admin" titulo="Panel de dirección" sub="Comunicados, plantillas y administración" />}
              <Fila href="/miembros/clientas" titulo="Clientas" sub="Fichas, planes y renovaciones" />
              <Fila href="/miembros/checkins" titulo="Revisiones" sub={`Revisión del ${periodo.etiqueta}`} />
              <Fila href="/miembros/analizador" titulo="Analizador" sub="Dónde está el freno de cada clienta" />
            </Grupo>
            <div className="mt-5">
              <CallCountdown callUrl={sala} />
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <AppShell />
      <main className="app-main relative min-h-screen">
        <div className="container-content relative z-10 py-6 lg:py-12">
          {cabecera}

          {/* Documentos pendientes de firma. Solo lo ven las clientas exentas:
              a las nuevas el guard ya las lleva directamente a firmarlos. */}
          {pendingDocs > 0 && (
            <div className="rounded-[14px] bg-warn-soft px-4 py-3.5 mb-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-warn">
                  Tienes {pendingDocs} documento{pendingDocs === 1 ? "" : "s"} pendiente{pendingDocs === 1 ? "" : "s"} de firma
                </p>
                <p className="text-[13px] text-warn/90">Solo te llevará un par de minutos.</p>
              </div>
              <Link href="/miembros/contrato" className="btn-brand text-sm px-4 !min-h-[40px] shrink-0">Rellenar y firmar</Link>
            </div>
          )}

          {/* Cuestionario sin entregar: sin él su coach no puede empezar. */}
          {huecosPerfil.length > 0 && (
            <div className="rounded-[14px] bg-surface-2 border border-line px-4 py-3.5 mb-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-ink">
                  {huecosPerfil.length === 1
                    ? "Queda una pregunta por contestar en tu cuestionario"
                    : `Quedan ${huecosPerfil.length} preguntas por contestar en tu cuestionario`}
                </p>
                <p className="text-[13px] text-ink-muted">
                  {/* Se nombra la que más cambia la pauta: «11 preguntas» no mueve
                      a nadie, «lo que te gusta comer» sí. */}
                  {huecosPerfil.some((f) => f.id === "alimentos_base")
                    ? "Entre ellas, qué alimentos te gustan: con eso tu plan se parece a lo que ya comes."
                    : "Son las que tu coach usa para ajustarte el plan."}
                </p>
              </div>
              <Link href="/miembros/perfil?tab=cuestionario" className="btn-outline text-sm px-4 !min-h-[40px] shrink-0">
                Completarlo
              </Link>
            </div>
          )}

          {faltaCuestionario && (
            <div className="rounded-[14px] bg-warn-soft px-4 py-3.5 mb-4 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-[15px] font-semibold text-warn">Te falta rellenar tu cuestionario</p>
                <p className="text-[13px] text-warn/90">Es lo que tu coach necesita para preparar tu plan.</p>
              </div>
              <Link href="/miembros/perfil?tab=cuestionario" className="btn-brand text-sm px-4 !min-h-[40px] shrink-0">Rellenarlo</Link>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-2 lg:gap-6 lg:items-start">
            <div className="flex flex-col gap-5 min-w-0">
              {/* Constancia: lo primero que ve */}
              <Link href="/miembros/perfil?tab=habitos" className="flex items-center gap-3.5 rounded-[14px] bg-warn-soft px-4 py-3.5">
                <Anillo hechos={hechosSemana} total={7} />
                <div className="min-w-0">
                  <p className="text-[16px] font-semibold text-ink leading-snug">{constancia.t}</p>
                  <p className="text-[14px] text-warn">{constancia.s}</p>
                </div>
              </Link>

              {/* Apuntar el día de un toque. Va aquí arriba a propósito: es lo
                  que alimenta el analizador y lo que sostiene la constancia. */}
              <ApuntarHoy
                hoy={{
                  water: deHoy?.water ?? null,
                  steps: deHoy?.steps ?? null,
                  sleep: deHoy?.sleep ?? null,
                  cycle_day: deHoy?.cycle_day ?? null,
                  energy: deHoy?.energy ?? null,
                  trained: deHoy?.trained ?? null,
                }}
                aguaObjetivo={aguaObjetivo}
                racha={racha}
              />

              {/* Lo que come hoy, que es la pregunta de cada día */}
              {filasComida.length > 0 && (
                <div>
                  <span className="group-label">{hoyComidas?.dia && !/^todos/i.test(hoyComidas.dia) ? `Hoy · ${hoyComidas.dia}` : "Hoy comes"}</span>
                  <ComidasDelDia comidas={filasComida} puedeMarcar={puedeMarcar} />
                </div>
              )}

              {/* Su recorrido: dónde está dentro del plan entero */}
              {recorrido && (
                <div>
                  <span className="group-label">Tu estrategia</span>
                  <FaseDeLaClienta fases={fases} progreso={recorrido} />
                </div>
              )}

              {/* Lo de hoy */}
              <Grupo label="Hoy">
                <Fila href="/miembros/checkins" titulo="Tu próxima revisión" sub={fechaCorta(prox.fecha)}
                  detalle={prox.pendiente ? (periodo.dia === 0 ? "hoy" : "sin subir") : prox.dias === 1 ? "mañana" : `en ${prox.dias} días`}
                  tono={prox.pendiente ? "warn" : "muted"} />
                <CallCountdown variant="fila" callUrl={sala} />
                <Link href="/miembros/perfil?tab=habitos" className="block px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3 text-[17px]">
                    <span className="text-ink">Agua</span>
                    {vasosHoy != null ? (
                      <span className="text-ink-subtle"><span className="text-ink">{textoLitros(litrosDeVasos(vasosHoy))}</span>{aguaObjetivo ? ` de ${textoLitros(aguaObjetivo)}` : ""}</span>
                    ) : (
                      <span className="text-brand">Apuntar</span>
                    )}
                  </div>
                  {aguaObjetivo ? <Barra pct={vasosHoy != null ? (LITROS_POR_VASO * vasosHoy / aguaObjetivo) * 100 : 0} className="mt-2" /> : null}
                </Link>
                <Link href="/miembros/perfil?tab=habitos" className="block px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3 text-[17px]">
                    <span className="text-ink">Pasos</span>
                    {pasosHoy != null ? (
                      <span className="text-ink-subtle"><span className="text-ink">{miles(pasosHoy)}</span>{pasosObjetivo ? ` de ${miles(pasosObjetivo)}` : ""}</span>
                    ) : (
                      <span className="text-brand">Apuntar</span>
                    )}
                  </div>
                  {pasosObjetivo ? <Barra pct={pasosHoy != null ? (pasosHoy / pasosObjetivo) * 100 : 0} className="mt-2" /> : null}
                </Link>
              </Grupo>

              {/* Acción principal */}
              <Link href={accion.href} className="btn-brand text-[17px] w-full !min-h-[50px]">{accion.label}</Link>

              {/* Onboarding: desaparece cuando los ha visto todos */}
              {showOnboarding && (
                <Grupo label="Onboarding" foot={`${videos.length - porVer} de ${videos.length} vistos.`}>
                  {videos.map((v) => (
                    <Fila
                      key={v.id}
                      href="/miembros/onboarding"
                      titulo={v.titulo}
                      sub={vistoOnboarding(v, vistos) ? "Visto" : v.descripcion}
                    />
                  ))}
                </Grupo>
              )}
            </div>

            <div className="flex flex-col gap-5 min-w-0">
              {notaCoach && (
                <Grupo label="De tu coach">
                  <NotaCoach texto={notaCoach.texto} inicial={inicialCoach} fecha={notaCoach.fecha} />
                  <FilaAccion><Link href={notaCoach.href}>Ver</Link></FilaAccion>
                </Grupo>
              )}

              <Grupo label="Tus planes">
                <Fila href="/miembros/perfil" titulo={nut?.title?.trim() || "Alimentación"}
                  sub={nut ? (renNut.toca ? `Se renueva el ${fechaCorta(renNut.toca)}` : undefined) : "Tu coach aún no lo ha subido"} />
                <Fila href="/miembros/perfil" titulo={ent?.title?.trim() ? `Entrenamiento · ${ent.title.trim()}` : "Entrenamiento"}
                  sub={ent ? (renEnt.toca ? `Vigente hasta el ${fechaCorta(renEnt.toca)}` : undefined) : "Tu coach aún no lo ha subido"} />
              </Grupo>

              {afiliadosOn && <TarjetaRecomienda />}

              <Grupo label="Más">
                <Fila href="/miembros/entreno" titulo="Mi entreno" sub={ent ? "Apunta tus pesos mientras entrenas" : "Cuando tengas plan de entrenamiento"} />
              </Grupo>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
