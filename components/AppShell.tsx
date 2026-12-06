"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Armazón de navegación del área de miembros.
 *
 * MÓVIL: una barra de pestañas abajo, al alcance del pulgar. Cinco para una
 * clienta; cuatro y un botón «Más» para la coach, que detrás tiene su trabajo.
 * Los avisos van en una campana en la cabecera.
 *
 * ESCRITORIO: una barra oscura flotante a la izquierda, con lo de cada una
 * agrupado por lo que es. Es oscura a propósito: el panel es una herramienta
 * de trabajo y el contenido —las fichas, las tablas, los números— va en claro
 * al lado; separar las dos cosas por color evita confundir «dónde estoy» con
 * «qué estoy mirando». La barra flota, con su hueco alrededor, porque así se
 * lee como un objeto aparte y no como un borde de la ventana.
 *
 * El pasillo que deja (240 px) es el mismo de antes, así que `main.app-main`
 * no cambia: 14 px de hueco + 212 de barra + 14 de hueco.
 *
 * Los iconos siguen la convención del iPhone: glifo relleno en la pestaña
 * activa, de línea en las demás. Son dibujos propios en ese estilo.
 *
 * Es un componente cliente porque necesita la ruta actual para marcar la
 * sección activa. No sabe nada de la sesión: el `admin` se lo pasa la página,
 * que es quien la ha comprobado en el servidor.
 */
type Icono = "tareas" | "ejercicios" | "inicio" | "perfil" | "revisiones" | "avisos" | "mas" | "entreno" | "formacion" | "fitai" | "herramientas" | "agenda" | "contratos" | "clientas" | "panel" | "leads" | "contabilidad" | "analizador" | "equipo" | "recomienda" | "salir";
type Item = { href: string; label: string; icon: Icono; coach?: boolean };

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Versión de línea (inactiva) de cada icono, 24×24. */
const LINEA: Record<Icono, JSX.Element> = {
  inicio: <path d="M3.8 11 12 4.2 20.2 11V19a1.8 1.8 0 0 1-1.8 1.8h-4v-6h-4.8v6h-4A1.8 1.8 0 0 1 3.8 19z" />,
  perfil: <><circle cx="12" cy="7.8" r="3.6" /><path d="M4.3 20.5c.5-3.9 3.8-6.2 7.7-6.2s7.2 2.3 7.7 6.2" /></>,
  revisiones: <><rect x="3.8" y="5" width="16.4" height="16" rx="2.2" /><path d="M8 5V4a1.2 1.2 0 0 1 1.2-1.2h5.6A1.2 1.2 0 0 1 16 4v1" /><path d="m8.8 13.2 2.4 2.4 4.4-4.8" /></>,
  avisos: <><path d="M6.4 13.6V9.2a5.6 5.6 0 0 1 11.2 0v4.4l1.7 2.2H4.7z" /><path d="M10 19.3a2 2 0 0 0 4 0" /></>,
  mas: <><circle cx="12" cy="12" r="8.7" /><circle cx="7.8" cy="12" r="1.3" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" /><circle cx="16.2" cy="12" r="1.3" fill="currentColor" stroke="none" /></>,
  entreno: <><path d="M4.4 9.6v4.8M7.2 7.4v9.2M16.8 7.4v9.2M19.6 9.6v4.8M7.2 12h9.6" /></>,
  formacion: <><rect x="2.8" y="4.8" width="18.4" height="14.4" rx="2.4" /><path d="m10.2 9.6 4.8 2.4-4.8 2.4z" /></>,
  tareas: <><rect x="4" y="4.5" width="16" height="16" rx="2.4" /><path d="m8.4 12.3 2.4 2.4 4.8-5.1" /></>,
  fitai: <><path d="M20.3 12.2c0 4-3.7 7.2-8.3 7.2-1 0-2-.15-2.9-.42L4.2 20.4l1.5-3.7A6.9 6.9 0 0 1 3.7 12.2c0-4 3.7-7.2 8.3-7.2s8.3 3.2 8.3 7.2z" /><path d="M8.6 12.1h.01M12 12.1h.01M15.4 12.1h.01" /></>,
  herramientas: <path d="M14.7 6.3a4 4 0 0 0 5 5L13 18l-3 3-4-4 3-3 6.7-6.7z" />,
  agenda: <><rect x="3.5" y="5" width="17" height="16" rx="2.4" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  contratos: <><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4M9 13h6M9 17h4" /></>,
  clientas: <><circle cx="9" cy="8" r="3.4" /><circle cx="17" cy="9" r="2.4" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M15 20a5 5 0 0 1 6.5-4.8" /></>,
  panel: <><rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.8" /><rect x="13" y="3.5" width="7.5" height="5" rx="1.8" /><rect x="13" y="10.5" width="7.5" height="10" rx="1.8" /><rect x="3.5" y="13" width="7.5" height="7.5" rx="1.8" /></>,
  leads: <path d="M4 5h16l-6 8v6l-4-2v-4z" />,
  contabilidad: <><rect x="4.5" y="3" width="15" height="18" rx="2.2" /><path d="M8.5 7.5h7M8.5 11.5h2M13 11.5h2.5M8.5 15h2M13 15h2.5M8.5 18h7" /></>,
  analizador: <><path d="M4 19V5M4 19h16" /><path d="M8 16v-4M12 16V8M16 16v-6" /></>,
  ejercicios: <><path d="M6.5 9v6M17.5 9v6M3.5 10.5v3M20.5 10.5v3M6.5 12h11" /></>,
  recomienda: <><path d="M12 21s-7.5-4.6-7.5-9.4A4.1 4.1 0 0 1 12 8.4a4.1 4.1 0 0 1 7.5 3.2C19.5 16.4 12 21 12 21z" /></>,
  equipo: <><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19.5c0-3 2.5-4.8 5.5-4.8s5.5 1.8 5.5 4.8" /><path d="M16 5.5a3.2 3.2 0 0 1 0 6M17.5 14.9c2 .6 3.5 2.2 3.5 4.6" /></>,
  salir: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M13 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5" /></>,
};

/** Versión rellena (activa) de las cinco pestañas. Las demás usan la de línea. */
const RELLENO: Partial<Record<Icono, JSX.Element>> = {
  inicio: <path fill="currentColor" stroke="none" d="M11.2 3.3a1.3 1.3 0 0 1 1.6 0l7.7 6.2c.3.3.5.7.5 1.1V19a2 2 0 0 1-2 2h-4.5v-6a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1v6H5a2 2 0 0 1-2-2v-8.4c0-.4.2-.8.5-1.1z" />,
  perfil: <g fill="currentColor" stroke="none"><circle cx="12" cy="7.8" r="4.3" /><path d="M3.5 20.2c.6-4.2 4.2-6.7 8.5-6.7s7.9 2.5 8.5 6.7c.1.6-.4 1.1-1 1.1h-15c-.6 0-1.1-.5-1-1.1z" /></g>,
  revisiones: <><path fill="currentColor" stroke="none" d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v.5H19a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h1.5V4A1.5 1.5 0 0 1 8 2.5z" /><path d="m8.6 13.2 2.4 2.4 4.6-4.9" stroke="rgb(var(--c-surface))" strokeWidth="1.9" /></>,
  avisos: <g fill="currentColor" stroke="none"><path d="M12 2.8a6.2 6.2 0 0 0-6.2 6.2v4.6l-1.6 2.1c-.5.7 0 1.6.8 1.6h14c.8 0 1.3-.9.8-1.6l-1.6-2.1V9A6.2 6.2 0 0 0 12 2.8z" /><path d="M9.6 19.4a2.4 2.4 0 0 0 4.8 0z" /></g>,
  formacion: <g stroke="none"><rect x="2.5" y="4.5" width="19" height="15" rx="2.7" fill="currentColor" /><path d="m10.1 9.3 5.3 2.7-5.3 2.7z" fill="rgb(var(--c-surface))" /></g>,
  mas: <g stroke="none"><circle cx="12" cy="12" r="9.5" fill="currentColor" /><circle cx="7.6" cy="12" r="1.4" fill="rgb(var(--c-surface))" /><circle cx="12" cy="12" r="1.4" fill="rgb(var(--c-surface))" /><circle cx="16.4" cy="12" r="1.4" fill="rgb(var(--c-surface))" /></g>,
};

function Icono({ nombre, on = false, tamano = 26 }: { nombre: Icono; on?: boolean; tamano?: number }) {
  const g = (on && RELLENO[nombre]) || LINEA[nombre];
  return (
    <svg width={tamano} height={tamano} viewBox="0 0 24 24" {...S} aria-hidden="true">{g}</svg>
  );
}

/*
 * Las de abajo: lo que hace ella, en el orden en que lo hace. «Revisión» son
 * los check-ins, que es como lo dice ella.
 *
 * «Mi entreno» está aquí por lo que dicen los números de 30 días: 18 clientas
 * tienen su plan perfectamente leído y NUNCA han apuntado un peso, mientras
 * abren el plan 859 veces. Lo que hacen a diario estaba en la barra y lo que
 * queremos que hagan estaba a dos toques, escondido tras «Más».
 */
const PESTANAS: Item[] = [
  { href: "/miembros", label: "Inicio", icon: "inicio" },
  { href: "/miembros/perfil", label: "Mi plan", icon: "perfil" },
  { href: "/miembros/entreno", label: "Mi entreno", icon: "entreno" },
  { href: "/miembros/formacion", label: "Formación", icon: "formacion" },
  { href: "/miembros/checkins", label: "Revisión", icon: "revisiones" },
];

/*
 * En la barra de una clienta caben cinco cosas y ahora hay cinco, así que el
 * botón «Más» ya no le hace falta: lo único que había detrás eran los Avisos,
 * que pasan a la campana de la cabecera. Un comunicado le llega al móvil como
 * notificación; la campana es para volver a leerlo, y desde cualquier pantalla.
 *
 * A la coach sí le queda «Más», porque detrás tiene sus diez secciones. Para
 * hacerle sitio, de las cinco de arriba se le quita «Mi entreno»: es la única
 * que no es suya —ella no entrena aquí— y sigue en la hoja «Más».
 */
const SIN_ENTRENO = (i: Item) => i.href !== "/miembros/entreno";

/*
 * Lo demás de una clienta.
 *
 * AQUÍ NO ESTÁN FitAI ni Herramientas, y es por los números de 30 días con 34
 * clientas: Herramientas, CERO personas; FitAI, dos personas y dos preguntas
 * en todo el mes, siendo lo más caro que tenemos por uso. Un apartado que no
 * usa nadie no es neutro: ocupa sitio y le quita atención a lo que sí mueve el
 * resultado, que es abrir su plan, entrenar y subir la revisión.
 *
 * Las pantallas siguen existiendo y se llega a ellas por enlace directo. Esto
 * no borra nada: deja de ofrecerlo.
 *
 * Antes salieron por lo mismo Dudas y Técnica, que acabaron retirándose del
 * todo.
 */
const RESTO: Item[] = [
  { href: "/miembros/comunicados", label: "Avisos", icon: "avisos" },
];

/*
 * EL TRABAJO DE LA COACH, AGRUPADO POR LO QUE ES.
 *
 * Eran diez entradas seguidas y había que leerlas todas para encontrar una.
 * Agrupadas se encuentran por dónde están, no por su nombre: lo del día
 * arriba, el dinero debajo, el contenido del programa después y los ajustes al
 * final. Son los mismos sitios: NINGUNO queda a un clic más de distancia, que
 * es lo que habría pasado metiéndolos detrás de cuatro carpetas.
 *
 * «Tareas» pasa a llamarse «Hoy» porque es lo primero que abre por la mañana y
 * «tareas» no distingue las suyas de las de las clientas. Los demás nombres se
 * quedan como estaban: cambiar el nombre de algo que ya sabe encontrar no la
 * ayuda, la despista.
 *
 * `soloCeo`: lo que el equipo no ve. Por omisión, todo lo nuevo es del CEO.
 * Agenda y Contratos redirigen a cualquier otra persona, así que enseñárselos
 * a una clienta sería un enlace que no lleva a ninguna parte.
 */
type ItemCoach = Item & { soloCeo?: boolean };
type GrupoCoach = { titulo: string; items: ItemCoach[] };

const GRUPOS_COACH: GrupoCoach[] = [
  {
    // Lo que abre por la mañana, en el orden en que lo hace. «Revisión» aquí
    // no es la suya: para ella esa pantalla es la cola de check-ins por mirar.
    titulo: "Tu día",
    items: [
      { href: "/miembros/tareas", label: "Hoy", icon: "tareas", coach: true },
      { href: "/miembros/checkins", label: "Revisión", icon: "revisiones", coach: true },
      { href: "/miembros/clientas", label: "Clientas", icon: "clientas", coach: true },
      { href: "/miembros/agenda", label: "Agenda", icon: "agenda", coach: true },
    ],
  },
  {
    titulo: "Dinero",
    items: [
      { href: "/miembros/contabilidad", label: "Contabilidad", icon: "contabilidad", coach: true, soloCeo: true },
      { href: "/miembros/leads", label: "Solicitudes", icon: "leads", coach: true, soloCeo: true },
      { href: "/miembros/contratos", label: "Contratos", icon: "contratos", coach: true, soloCeo: true },
    ],
  },
  {
    titulo: "El programa",
    items: [
      // Va directo al panel: desde ahí se llega en un clic a lo que ve ella,
      // y es lo que hace más veces.
      { href: "/miembros/formacion/gestionar", label: "Formación", icon: "formacion", coach: true },
      { href: "/miembros/ejercicios", label: "Ejercicios", icon: "ejercicios", coach: true },
      { href: "/miembros/analizador", label: "Analizador", icon: "analizador", coach: true },
    ],
  },
  {
    titulo: "La plataforma",
    items: [
      { href: "/miembros/admin", label: "Panel", icon: "panel", coach: true, soloCeo: true },
      { href: "/miembros/equipo", label: "Equipo", icon: "equipo", coach: true, soloCeo: true },
      { href: "/miembros/comunicados", label: "Avisos", icon: "avisos", coach: true },
    ],
  },
  {
    // Lo suyo de verdad, al final: es lo que menos abre estando trabajando.
    titulo: "Tuyo",
    items: [
      { href: "/miembros/perfil", label: "Mi plan", icon: "perfil", coach: true },
      { href: "/miembros/entreno", label: "Mi entreno", icon: "entreno", coach: true },
    ],
  },
];

/** Las mismas entradas en una sola lista, para la hoja «Más» del móvil. */
const COACH: ItemCoach[] = GRUPOS_COACH.flatMap((g) => g.items);

function activa(pathname: string, href: string): boolean {
  if (href === "/miembros") return pathname === "/miembros";
  return pathname === href || pathname.startsWith(href + "/");
}

export default function AppShell({ admin = false, ceo = true }: { admin?: boolean; ceo?: boolean }) {
  // `admin` = trabaja con las clientas (CEO o equipo). `ceo` = manda.
  const pathname = usePathname() ?? "";
  const [masAbierto, setMasAbierto] = useState(false);

  // Un grupo entero puede quedarse vacío para quien no es el CEO —«Dinero» es
  // suyo entero—, y un título solo no es un grupo: se cae con sus entradas.
  const gruposCoach = admin
    ? GRUPOS_COACH
      .map((g) => ({ ...g, items: g.items.filter((x) => ceo || !x.soloCeo) }))
      .filter((g) => g.items.length > 0)
    : [];
  const deCoach = gruposCoach.flatMap((g) => g.items);

  // La hoja «Más» se cierra sola al navegar y con Escape.
  useEffect(() => { setMasAbierto(false); }, [pathname]);
  useEffect(() => {
    if (!masAbierto) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMasAbierto(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [masAbierto]);

  // La barra de abajo: cinco para ella, cuatro y «Más» para la coach.
  const pestanas = admin ? PESTANAS.filter(SIN_ENTRENO) : PESTANAS;
  // En la hoja no se repite lo que ya está en la barra. Se mira también el
  // nombre: «Formación» lleva a sitios distintos según quién seas, y dos
  // entradas con el mismo rótulo son dos oportunidades de equivocarse.
  const yaEnLaBarra = new Set(pestanas.flatMap((i) => [i.href, i.label]));
  const secundarias = admin
    ? deCoach.filter((i) => !yaEnLaBarra.has(i.href) && !yaEnLaBarra.has(i.label))
    : [];
  const gruposHoja = gruposCoach
    .map((g) => ({ ...g, items: g.items.filter((i) => secundarias.includes(i)) }))
    .filter((g) => g.items.length > 0);
  const masActivo = secundarias.some((i) => activa(pathname, i.href));
  const avisosActivo = activa(pathname, "/miembros/comunicados");

  /*
   * Una entrada de la barra oscura.
   *
   * Activa: relleno amarillo con el texto en tinta (11:1). Inactiva: el color
   * del papel al 75 % sobre la tinta (9,3:1). Los dos pasan de sobra, que es
   * la razón de que la activa NO sea texto blanco sobre amarillo: eso da 1,6:1
   * y las palabras desaparecen.
   */
  const enlaceLateral = (i: Item) => {
    const on = activa(pathname, i.href);
    return (
      <Link
        key={i.href}
        href={i.href}
        aria-current={on ? "page" : undefined}
        className={`flex items-center gap-3 rounded-[12px] px-3 min-h-[40px] text-[13.5px] transition-colors ${
          on ? "bg-accent text-ink font-bold" : "text-page/75 font-medium hover:bg-page/10 hover:text-page"
        }`}
      >
        <Icono nombre={i.icon} on={on} tamano={19} />
        {i.label}
      </Link>
    );
  };

  /** Una entrada de la hoja «Más» del móvil. Va en claro, como el resto. */
  const enlaceHoja = (i: Item) => {
    const on = activa(pathname, i.href);
    return (
      <Link
        key={i.href}
        href={i.href}
        className={`flex items-center gap-3 rounded-xl px-3 min-h-[48px] text-[17px] ${
          on ? "bg-brand-soft text-ink" : "text-ink"
        }`}
      >
        <span className={on ? "text-brand" : "text-ink-muted"}><Icono nombre={i.icon} tamano={22} /></span>
        {i.label}
      </Link>
    );
  };

  const tituloGrupo = (t: string) => (
    <p className="px-3 pt-3 pb-1 text-[9.5px] font-extrabold uppercase tracking-[0.15em] text-page/55">{t}</p>
  );

  return (
    <>
      {/* ESCRITORIO: barra oscura flotante */}
      {/*
        La marca arriba y «cerrar sesión» abajo se quedan quietas; lo que se
        desplaza es solo la lista del medio. Con cinco grupos no siempre cabe
        todo en una pantalla de portátil, y lo que no puede pasar es que la
        salida se vaya por debajo del borde.
      */}
      <aside className="hidden lg:flex fixed left-[14px] top-[14px] bottom-[14px] z-40 w-[212px] flex-col rounded-[26px] bg-ink px-3 py-5 shadow-[0_24px_50px_-26px_rgb(31_27_22/0.6)]">
        <Link href="/miembros" className="flex shrink-0 items-center gap-2.5 px-2 pb-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-accent text-[12px] font-extrabold text-ink" aria-hidden="true">FA</span>
          <span className="min-w-0 text-[13px] font-extrabold leading-tight tracking-tight text-page">
            Programa FITCON
          </span>
        </Link>

        <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        {admin ? (
          <>
            {enlaceLateral(PESTANAS[0])}
            {gruposCoach.map((g) => (
              <div key={g.titulo}>
                {tituloGrupo(g.titulo)}
                <div className="flex flex-col gap-0.5">{g.items.map(enlaceLateral)}</div>
              </div>
            ))}
          </>
        ) : (
          <>
            {PESTANAS.map(enlaceLateral)}
            {tituloGrupo("Más")}
            {RESTO.map(enlaceLateral)}
          </>
        )}
        </div>

        <a
          href="/api/miembros/salir"
          className="mt-3 flex shrink-0 items-center gap-3 rounded-[12px] border-t border-page/15 px-3 pt-3 min-h-[40px] text-[13.5px] font-medium text-page/60 hover:text-page"
        >
          <Icono nombre="salir" tamano={19} />
          Cerrar sesión
        </a>
      </aside>

      {/*
        MÓVIL: la marca y la campana de los avisos.

        La campana no lleva número. Para ponerlo habría que saber cuántos
        comunicados no ha abierto, y eso no se guarda: un «3» inventado es peor
        que no poner nada. Lo que sí hace es estar en todas las pantallas.
      */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-40 h-14 flex items-center gap-3 px-5 bg-page/90 backdrop-blur">
        <Link href="/miembros" className="flex-1 font-bold text-[15px] tracking-tight text-ink">
          Programa <span className="text-brand">FITCON</span>
        </Link>
        <Link
          href="/miembros/comunicados"
          aria-label="Avisos"
          aria-current={avisosActivo ? "page" : undefined}
          className={`-mr-2 grid h-11 w-11 place-items-center rounded-full ${avisosActivo ? "text-brand" : "text-ink-muted"}`}
        >
          <Icono nombre="avisos" on={avisosActivo} tamano={23} />
        </Link>
      </header>

      {/* MÓVIL: barra de pestañas */}
      <nav
        aria-label="Secciones"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 flex items-stretch px-1 pt-1.5 bg-surface/95 backdrop-blur border-t border-line"
        style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
      >
        {pestanas.map((i) => {
          const on = activa(pathname, i.href);
          return (
            <Link
              key={i.href}
              href={i.href}
              aria-current={on ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-[3px] min-h-[52px] rounded-lg text-[10px] font-medium ${
                on ? "text-brand" : "text-ink-subtle"
              }`}
            >
              <Icono nombre={i.icon} on={on} tamano={24} />
              {i.label}
            </Link>
          );
        })}
        {secundarias.length > 0 && (
        <button
          type="button"
          onClick={() => setMasAbierto((v) => !v)}
          aria-expanded={masAbierto}
          aria-controls="hoja-mas"
          className={`flex flex-1 flex-col items-center justify-center gap-[3px] min-h-[52px] rounded-lg text-[10px] font-medium ${
            masAbierto || masActivo ? "text-brand" : "text-ink-subtle"
          }`}
        >
          <Icono nombre="mas" on={masAbierto || masActivo} tamano={24} />
          Más
        </button>
        )}
      </nav>

      {/* MÓVIL: hoja «Más», con los mismos grupos que la barra de escritorio */}
      {masAbierto && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Más secciones">
          <button
            type="button"
            aria-label="Cerrar"
            onClick={() => setMasAbierto(false)}
            className="absolute inset-0 bg-ink/30"
          />
          <div
            id="hoja-mas"
            className="absolute bottom-0 left-0 right-0 max-h-[85vh] overflow-y-auto rounded-t-[18px] bg-surface p-3 shadow-card animate-fade-up"
            style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line-strong" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              {gruposHoja.map((g) => (
                <div key={g.titulo}>
                  <p className="px-3 pb-1 pt-2 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-subtle">{g.titulo}</p>
                  {g.items.map(enlaceHoja)}
                </div>
              ))}
              <a href="/api/miembros/salir" className="flex items-center gap-3 rounded-xl px-3 min-h-[48px] text-[17px] text-ink-muted border-t border-line mt-2 pt-2">
                <Icono nombre="salir" tamano={22} />
                Cerrar sesión
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
