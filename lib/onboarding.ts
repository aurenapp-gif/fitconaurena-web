/**
 * El onboarding: los vídeos que ve una clienta nada más entrar.
 *
 * Sustituye a la lista de «primeros pasos» que se tachaba sola. Aquella decía
 * lo que le faltaba por hacer; estos le explican qué va a hacer y por qué, que
 * es lo que de verdad no sabe el primer día.
 *
 * DÓNDE SE GESTIONAN: en el panel de la formación. Un módulo marcado como
 * «onboarding» manda: sus vídeos, en su orden y con sus títulos, son los que
 * ve ella (ver `lib/onboarding-datos.ts`). La lista de abajo queda como
 * respaldo mientras no haya ningún módulo marcado, y es la que se importa al
 * panel con un botón.
 *
 * PARA AÑADIR LOS VÍDEOS A ESTA LISTA DE RESPALDO: pega el enlace en `url`, abajo. Vale tanto un enlace
 * de Vimeo como de YouTube; se reconoce solo. Mientras un vídeo no tenga
 * enlace, no se enseña —ni a medias ni con un hueco—, así que se pueden ir
 * subiendo de uno en uno.
 */

export type VideoOnboarding = {
  /** Identificador estable. Se usa en la dirección y en el registro de vistas. */
  id: string;
  titulo: string;
  /** Una línea de qué va, para que sepa si le toca ahora o después. */
  descripcion: string;
  /** Enlace de Vimeo o de YouTube. Vacío = todavía no está. */
  url: string;
  /** Proporción del vídeo. Por defecto 16:9; los grabados en 4:3 se ven sin franjas negras. */
  formato?: "16:9" | "4:3";
  /**
   * El id con el que se apuntaba antes como visto, si este vídeo viene de la
   * lista de respaldo. Así, al pasar el onboarding al panel, quien ya lo había
   * visto no tiene que volver a verlo.
   */
  alias?: string;
};

/** ¿Lo tiene visto? Vale su id y, si lo tiene, el de antes. */
export function vistoOnboarding(v: Pick<VideoOnboarding, "id" | "alias">, vistos: Set<string>): boolean {
  return vistos.has(v.id) || (!!v.alias && vistos.has(v.alias));
}

/** Clave para comparar dos enlaces: el mismo vídeo aunque se haya copiado distinto. */
function claveDeVideo(url: string): string | null {
  const f = fuenteDeVideo(url);
  return f ? `${f.plataforma}:${f.id}` : null;
}

/**
 * Los vídeos de un módulo de la formación, convertidos en el onboarding.
 *
 * Cada uno conserva el id de la lista de respaldo si es el mismo vídeo, para
 * que lo visto siga contando como visto.
 */
export function onboardingDesdeModulo(
  filas: { id: string; title: string; description: string | null; url: string; position: number | null }[],
  respaldo: VideoOnboarding[] = ONBOARDING,
): VideoOnboarding[] {
  const porClave = new Map<string, VideoOnboarding>();
  for (const v of respaldo) {
    const k = claveDeVideo(v.url);
    if (k) porClave.set(k, v);
  }
  return [...filas]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .filter((f) => fuenteDeVideo(f.url) !== null)
    .map((f) => {
      const antes = porClave.get(claveDeVideo(f.url) ?? "");
      return {
        id: f.id,
        titulo: f.title,
        descripcion: f.description ?? "",
        url: f.url,
        ...(antes?.formato ? { formato: antes.formato } : {}),
        ...(antes ? { alias: antes.id } : {}),
      };
    });
}

export const ONBOARDING: VideoOnboarding[] = [
  {
    id: "primeros-pasos",
    titulo: "Primeros pasos y revisión inicial",
    descripcion: "Cómo moverte por aquí y qué hacer esta primera semana.",
    url: "https://vimeo.com/1257329210",
  },
  {
    id: "canales-contacto",
    titulo: "Canales de contacto y horarios de atención",
    descripcion: "Por dónde escribirnos según lo que necesites y cuándo te respondemos.",
    url: "https://vimeo.com/1257330021",
    formato: "4:3",
  },
  {
    id: "dudas-semanales",
    titulo: "Resolución de dudas semanales",
    descripcion: "Cómo y cuándo resolvemos tus dudas cada semana.",
    url: "https://vimeo.com/1257332432",
    formato: "4:3",
  },
  {
    id: "estrategia",
    titulo: "Estrategia y plan de acción",
    descripcion: "Por qué tu plan es el que es y cómo vamos a llegar a tu objetivo.",
    url: "https://vimeo.com/1230178676/603f138a62",
  },
  {
    id: "kpis",
    titulo: "KPIs y objetivos diarios",
    descripcion: "Qué medimos cada día y cada quince, y por qué eso es lo que marca el progreso.",
    url: "https://vimeo.com/1230178688/a91e43ed40",
  },
];

export function buscaVideoOnboarding(id: string): VideoOnboarding | undefined {
  return ONBOARDING.find((v) => v.id === id);
}

/** Los que ya tienen enlace. Si no hay ninguno, la sección no aparece. */
export function onboardingDisponible(): VideoOnboarding[] {
  return ONBOARDING.filter((v) => fuenteDeVideo(v.url) !== null);
}

export type FuenteVideo =
  | { plataforma: "vimeo"; id: string; hash: string | null }
  | { plataforma: "youtube"; id: string };

/**
 * De dónde sale el vídeo, a partir del enlace.
 *
 * Vimeo tiene dos formas: el enlace normal (vimeo.com/123456789) y el de un
 * vídeo privado, que lleva un segundo número detrás (vimeo.com/123456789/ab12cd).
 * Ese segundo trozo es la llave y hay que pasarla al reproductor, porque si no
 * el vídeo privado no se abre.
 */
export function fuenteDeVideo(urlOrId: string): FuenteVideo | null {
  const s = (urlOrId ?? "").trim();
  if (!s) return null;

  const vimeo = s.match(/vimeo\.com\/(?:video\/)?(\d{6,})(?:[/?]([\w-]+))?/i);
  if (vimeo) return { plataforma: "vimeo", id: vimeo[1], hash: vimeo[2] ?? null };
  if (/^\d{6,}$/.test(s)) return { plataforma: "vimeo", id: s, hash: null };

  if (/^[\w-]{11}$/.test(s)) return { plataforma: "youtube", id: s };
  const yt = s.match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{11})/);
  if (yt) return { plataforma: "youtube", id: yt[1] };

  return null;
}

/** La dirección que se le da al reproductor, ya lista para incrustar. */
export function urlDeReproductor(f: FuenteVideo): string {
  if (f.plataforma === "vimeo") {
    const llave = f.hash ? `h=${encodeURIComponent(f.hash)}&` : "";
    return `https://player.vimeo.com/video/${f.id}?${llave}title=0&byline=0&portrait=0&dnt=1&playsinline=1`;
  }
  return `https://www.youtube-nocookie.com/embed/${f.id}?rel=0&playsinline=1`;
}
