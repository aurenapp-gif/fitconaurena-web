/**
 * De dónde sale el onboarding que ve una clienta.
 *
 * Si en el panel de la formación hay un módulo marcado como onboarding, manda
 * ese módulo: sus vídeos, en su orden y con sus títulos. Así la coach lo
 * gestiona igual que el resto —renombrar, ordenar, mover de un módulo a otro—
 * sin tocar código. Si no hay ninguno marcado (o la tabla todavía no existe),
 * se usa la lista de respaldo de `lib/onboarding.ts`, como hasta ahora.
 *
 * El módulo marcado se guarda en los ajustes (`app_settings`), que ya existe:
 * no hace falta ejecutar nada nuevo en la base de datos.
 */

import { sbSelect } from "@/lib/supabase";
import { leerAjuste } from "@/lib/ajustes";
import { esId, type VideoFila } from "@/lib/formacion";
import { fuenteDeVideo, onboardingDisponible, onboardingDesdeModulo, type VideoOnboarding } from "@/lib/onboarding";

export const AJUSTE_MODULO_ONBOARDING = "onboarding_modulo";

/** El módulo de la formación que hace de onboarding, si hay uno marcado. */
export async function moduloOnboarding(): Promise<string | null> {
  const id = await leerAjuste(AJUSTE_MODULO_ONBOARDING);
  return id && esId(id) ? id : null;
}

/**
 * Proporción de un vídeo de Vimeo, preguntándosela a Vimeo una vez al día.
 * Así un vídeo grabado en 4:3 se ve sin franjas negras sin que nadie tenga que
 * decirlo. Si Vimeo no contesta, se queda en 16:9.
 */
async function formatoDeVimeo(url: string): Promise<"16:9" | "4:3" | undefined> {
  const f = fuenteDeVideo(url);
  if (!f || f.plataforma !== "vimeo") return undefined;
  try {
    const enlace = `https://vimeo.com/${f.id}${f.hash ? `/${f.hash}` : ""}`;
    const r = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(enlace)}`, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return undefined;
    const d = (await r.json()) as { width?: number; height?: number };
    if (!d.width || !d.height) return undefined;
    return d.width / d.height < 1.55 ? "4:3" : "16:9";
  } catch {
    return undefined;
  }
}

/** Los vídeos del onboarding que ve una clienta, ya en orden. */
export async function videosDelOnboarding(): Promise<VideoOnboarding[]> {
  const modulo = await moduloOnboarding();
  if (modulo) {
    try {
      const filas = await sbSelect<VideoFila>(
        "training_videos",
        `select=id,section_id,title,description,url,minutes,position&section_id=eq.${modulo}&order=position.asc`,
      );
      const videos = onboardingDesdeModulo(filas);
      if (videos.length) {
        return Promise.all(
          videos.map(async (v) => (v.formato ? v : { ...v, formato: (await formatoDeVimeo(v.url)) ?? v.formato })),
        );
      }
    } catch (e) {
      console.error("[onboarding] módulo", e);
    }
  }
  return onboardingDisponible();
}
