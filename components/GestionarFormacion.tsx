"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ModuloFila, VideoFila } from "@/lib/formacion";

/**
 * El panel de la formación: crear módulos, pegar vídeos y ordenarlos.
 *
 * Todo pasa por `/api/miembros/formacion`, que vuelve a comprobar quién llama:
 * esconder un botón no es una cerradura.
 *
 * MOVER ARRIBA Y ABAJO, NO ARRASTRAR. Arrastrar se ve muy bien en una maqueta
 * y es un infierno con el dedo en un móvil, además de inaccesible con teclado.
 * Dos flechas hacen lo mismo, se entienden solas y funcionan en todas partes.
 * Para pasar un vídeo a otro módulo: Editar → Módulo. Llega al final de ese
 * módulo y desde ahí se ordena con las flechas.
 */

type Props = { modulos: ModuloFila[]; videos: VideoFila[]; onboardingId: string | null };

const vacío = { title: "", description: "", url: "", minutes: "", unlock_week: "", section_id: "" };

export default function GestionarFormacion({ modulos, videos, onboardingId }: Props) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Qué formulario está abierto: `nuevo-modulo`, `video:<idMódulo>`, `editar:<id>`. */
  const [abierto, setAbierto] = useState<string | null>(null);
  const [campos, setCampos] = useState({ ...vacío });

  const porModulo = (id: string) => videos.filter((v) => v.section_id === id);

  async function llamar(metodo: string, cuerpo?: unknown, query = "") {
    setOcupado(true);
    setError(null);
    try {
      const r = await fetch(`/api/miembros/formacion${query}`, {
        method: metodo,
        headers: cuerpo ? { "Content-Type": "application/json" } : undefined,
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) {
        setError(d?.error ?? "No se ha podido guardar.");
        return false;
      }
      setAbierto(null);
      setCampos({ ...vacío });
      router.refresh();
      return true;
    } catch {
      setError("No se ha podido guardar. Mira la conexión.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  /** Intercambia la posición de dos elementos de la misma lista. */
  async function mover(
    clave: "modulo" | "video",
    lista: { id: string; position: number | null }[],
    i: number,
    delta: number,
  ) {
    const j = i + delta;
    if (j < 0 || j >= lista.length) return;
    const a = lista[i], b = lista[j];
    // Las posiciones se reescriben por índice: si dos filas llegaron con la
    // misma (o sin ninguna), intercambiar los valores no movería nada.
    await llamar("PATCH", { [clave]: { id: a.id, position: j } });
    await llamar("PATCH", { [clave]: { id: b.id, position: i } });
  }

  const campo = (k: keyof typeof vacío) => ({
    value: campos[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setCampos((c) => ({ ...c, [k]: e.target.value })),
  });

  const entrada = "w-full rounded-[12px] bg-surface-2 px-3 py-2.5 text-[15px] text-ink ring-1 ring-inset ring-line focus:outline-none focus:ring-2 focus:ring-brand";
  const etiqueta = "block text-[11px] font-bold uppercase tracking-[0.08em] text-ink-subtle mb-1";

  return (
    <div className="flex flex-col gap-4">
      {/*
        El aviso NO es decorativo y va arriba a propósito. Un vídeo «oculto en
        Vimeo» no es un vídeo privado: el enlace acaba en el HTML de la página y
        cualquiera que entre a su cuenta puede copiarlo y mandarlo por WhatsApp.
        Lo único que de verdad lo cierra lo tiene que hacer Vimeo.
      */}
      <div className="rounded-[14px] bg-warn-soft px-4 py-3">
        <p className="text-[13px] font-bold text-warn">Antes de subir el primero: cierra los vídeos en Vimeo</p>
        <p className="mt-1 text-[13px] leading-relaxed text-warn/90">
          Un vídeo «oculto en Vimeo» no es un vídeo privado. El enlace que pegues aquí acaba en el código de
          la página, y cualquiera que entre a su cuenta puede copiarlo y reenviarlo: funcionará desde
          cualquier sitio. Para que solo se pueda ver dentro de fitconaurena.com hay que decírselo a Vimeo,
          en el vídeo o en los ajustes de la carpeta:
          <br />
          <strong className="font-semibold">Privacy → Where can this be embedded? → Specific domains → fitconaurena.com</strong>
          <br />
          <strong className="font-semibold">Privacy → Who can watch? → Hide from Vimeo</strong>
          <br />
          Eso lo controla Vimeo en su servidor y hace falta un plan de pago suyo (Starter o superior). Sin ese
          ajuste la formación funciona igual, pero es material que se puede reenviar.
        </p>
      </div>

      {/* EL ONBOARDING: un módulo de aquí hace de onboarding y se gestiona como los demás. */}
      {onboardingId && modulos.some((m) => m.id === onboardingId) ? (
        <div className="rounded-[14px] bg-surface px-4 py-3 shadow-card">
          <p className="text-[13px] font-bold text-ink">
            Onboarding: «{modulos.find((m) => m.id === onboardingId)?.title}»
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
            Los vídeos de ese módulo, en su orden y con sus títulos, son los que ve cada clienta en su
            onboarding nada más entrar. Renómbralos, ordénalos o muévelos aquí como cualquier otro.
          </p>
        </div>
      ) : (
        <div className="rounded-[14px] bg-surface px-4 py-3 shadow-card">
          <p className="text-[13px] font-bold text-ink">El onboarding todavía no se gestiona desde aquí</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-muted">
            Ahora mismo las clientas ven la lista fija de vídeos de bienvenida. Pásala a un módulo y la
            gestionarás desde este panel: renombrar, ordenar y mover vídeos de un módulo a otro.
          </p>
          <button type="button" disabled={ocupado} className="btn-brand mt-3 text-sm px-5 py-2.5"
            onClick={() => llamar("POST", { importarOnboarding: true })}>
            Pasar el onboarding a un módulo
          </button>
        </div>
      )}

      {error && (
        <p role="status" className="rounded-[12px] bg-danger-soft px-4 py-3 text-[14px] font-semibold text-danger">
          {error}
        </p>
      )}

      {modulos.map((s, i) => {
        const vs = porModulo(s.id);
        return (
          <div key={s.id} className="overflow-hidden rounded-[var(--r-card)] bg-surface shadow-card">
            <div className="flex items-center gap-3 bg-surface-2 px-4 py-3">
              <span className="grid h-[25px] w-[25px] shrink-0 place-items-center rounded-[8px] bg-accent text-[11px] font-bold text-ink">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-bold leading-snug text-ink">
                  {s.title}
                  {s.id === onboardingId && (
                    <span className="ml-2 rounded-full bg-accent px-2 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-ink">Onboarding</span>
                  )}
                </span>
                <span className="block text-[11px] font-semibold text-ink-subtle">
                  {vs.length} vídeo{vs.length === 1 ? "" : "s"}
                  {/* Un módulo sin vídeos no se le enseña a ella: se puede
                      crear el índice entero hoy e ir grabando sin que vea
                      cáscaras vacías. Aquí hay que decirlo, o parece que no
                      se ha guardado. */}
                  {vs.length === 0
                    ? " · todavía no lo ve ninguna clienta"
                    : s.unlock_week ? ` · se abre en la semana ${s.unlock_week}` : " · abierto desde el primer día"}
                </span>
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button type="button" disabled={ocupado || i === 0} onClick={() => mover("modulo", modulos, i, -1)}
                  aria-label={`Subir ${s.title}`} className="grid h-9 w-9 place-items-center rounded-[10px] text-ink-muted hover:bg-surface disabled:opacity-30">↑</button>
                <button type="button" disabled={ocupado || i === modulos.length - 1} onClick={() => mover("modulo", modulos, i, 1)}
                  aria-label={`Bajar ${s.title}`} className="grid h-9 w-9 place-items-center rounded-[10px] text-ink-muted hover:bg-surface disabled:opacity-30">↓</button>
                <button type="button" disabled={ocupado}
                  onClick={() => {
                    setAbierto(abierto === `editar:${s.id}` ? null : `editar:${s.id}`);
                    setCampos({ ...vacío, title: s.title, description: s.description ?? "", unlock_week: s.unlock_week ? String(s.unlock_week) : "" });
                  }}
                  className="rounded-[10px] px-2.5 py-2 text-[12px] font-semibold text-ink-muted hover:bg-surface">Editar</button>
              </div>
            </div>

            {abierto === `editar:${s.id}` && (
              <div className="flex flex-col gap-3 border-t border-line px-4 py-4">
                <div><label className={etiqueta} htmlFor={`t-${s.id}`}>Título</label>
                  <input id={`t-${s.id}`} className={entrada} {...campo("title")} /></div>
                <div><label className={etiqueta} htmlFor={`d-${s.id}`}>De qué va (opcional)</label>
                  <textarea id={`d-${s.id}`} rows={2} className={entrada} {...campo("description")} /></div>
                <div><label className={etiqueta} htmlFor={`w-${s.id}`}>Se abre en la semana (vacío = desde el primer día)</label>
                  <input id={`w-${s.id}`} type="number" min={2} max={52} className={entrada} {...campo("unlock_week")} /></div>
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" disabled={ocupado} className="btn-brand text-sm px-5 py-2.5"
                    onClick={() => llamar("PATCH", { modulo: { id: s.id, title: campos.title, description: campos.description, unlock_week: campos.unlock_week } })}>
                    Guardar
                  </button>
                  <button type="button" disabled={ocupado} className="text-[13px] font-semibold text-ink-muted"
                    onClick={() => llamar("PATCH", { onboarding: { id: s.id === onboardingId ? null : s.id } })}>
                    {s.id === onboardingId ? "Dejar de usarlo como onboarding" : "Usarlo como onboarding"}
                  </button>
                  <button type="button" disabled={ocupado} className="text-[13px] font-semibold text-danger"
                    onClick={() => {
                      const aviso = vs.length > 0
                        ? `Se borrará «${s.title}» y sus ${vs.length} vídeo${vs.length === 1 ? "" : "s"}. Los vídeos siguen en Vimeo: lo que se borra es la lista.`
                        : `Se borrará «${s.title}».`;
                      if (confirm(aviso)) llamar("DELETE", undefined, `?modulo=${s.id}`);
                    }}>
                    Borrar el módulo
                  </button>
                </div>
              </div>
            )}

            <ul className="px-4">
              {vs.map((v, j) => (
                <li key={v.id} className="flex items-center gap-3 border-b border-line/60 py-3 last:border-b-0">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold leading-snug text-ink">{v.title}</span>
                    <span className="block truncate font-mono text-[11px] text-ink-subtle">{v.url}</span>
                  </span>
                  {v.minutes && <span className="shrink-0 text-[11px] font-bold text-ink-subtle">{v.minutes} min</span>}
                  <button type="button" disabled={ocupado || j === 0} onClick={() => mover("video", vs, j, -1)}
                    aria-label={`Subir ${v.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink-muted hover:bg-surface-2 disabled:opacity-30">↑</button>
                  <button type="button" disabled={ocupado || j === vs.length - 1} onClick={() => mover("video", vs, j, 1)}
                    aria-label={`Bajar ${v.title}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] text-ink-muted hover:bg-surface-2 disabled:opacity-30">↓</button>
                  <button type="button" disabled={ocupado}
                    onClick={() => {
                      setAbierto(abierto === `editar:${v.id}` ? null : `editar:${v.id}`);
                      setCampos({ ...vacío, title: v.title, description: v.description ?? "", url: v.url, minutes: v.minutes ? String(v.minutes) : "", section_id: v.section_id });
                    }}
                    className="shrink-0 rounded-[10px] px-2.5 py-2 text-[12px] font-semibold text-ink-muted hover:bg-surface-2">Editar</button>
                </li>
              ))}
            </ul>

            {vs.map((v) => abierto === `editar:${v.id}` && (
              <div key={`f-${v.id}`} className="flex flex-col gap-3 border-t border-line px-4 py-4">
                <div><label className={etiqueta} htmlFor={`vt-${v.id}`}>Título</label>
                  <input id={`vt-${v.id}`} className={entrada} {...campo("title")} /></div>
                <div><label className={etiqueta} htmlFor={`vu-${v.id}`}>Enlace de Vimeo</label>
                  <input id={`vu-${v.id}`} className={entrada} {...campo("url")} /></div>
                <div className="flex gap-3">
                  <div className="flex-1"><label className={etiqueta} htmlFor={`vm-${v.id}`}>Minutos (opcional)</label>
                    <input id={`vm-${v.id}`} type="number" min={1} max={600} className={entrada} {...campo("minutes")} /></div>
                </div>
                <div><label className={etiqueta} htmlFor={`vd-${v.id}`}>De qué va (opcional)</label>
                  <textarea id={`vd-${v.id}`} rows={3} className={entrada} {...campo("description")} /></div>
                {/* Moverlo a otro módulo: va al final de ese módulo y desde ahí se
                    ordena con las flechas, como cualquier otro. */}
                <div><label className={etiqueta} htmlFor={`vs-${v.id}`}>Módulo</label>
                  <select id={`vs-${v.id}`} className={entrada} {...campo("section_id")}>
                    {modulos.map((m, k) => (
                      <option key={m.id} value={m.id}>{k + 1} · {m.title}{m.id === v.section_id ? " (el actual)" : ""}</option>
                    ))}
                  </select></div>
                <div className="flex items-center gap-3">
                  <button type="button" disabled={ocupado} className="btn-brand text-sm px-5 py-2.5"
                    onClick={() => {
                      const mueve = campos.section_id && campos.section_id !== v.section_id;
                      llamar("PATCH", {
                        video: {
                          id: v.id, title: campos.title, url: campos.url, minutes: campos.minutes, description: campos.description,
                          ...(mueve ? { section_id: campos.section_id, position: porModulo(campos.section_id).length } : {}),
                        },
                      });
                    }}>
                    Guardar
                  </button>
                  <button type="button" disabled={ocupado} className="text-[13px] font-semibold text-danger"
                    onClick={() => { if (confirm(`Se quitará «${v.title}» de la lista. El vídeo sigue en Vimeo.`)) llamar("DELETE", undefined, `?video=${v.id}`); }}>
                    Quitar el vídeo
                  </button>
                </div>
              </div>
            ))}

            {abierto === `video:${s.id}` ? (
              <div className="flex flex-col gap-3 border-t border-line px-4 py-4">
                <div><label className={etiqueta} htmlFor={`nt-${s.id}`}>Título del vídeo</label>
                  <input id={`nt-${s.id}`} className={entrada} {...campo("title")} placeholder="Cómo calentar antes de empuje" /></div>
                <div><label className={etiqueta} htmlFor={`nu-${s.id}`}>Enlace de Vimeo</label>
                  <input id={`nu-${s.id}`} className={entrada} {...campo("url")} placeholder="https://vimeo.com/1230178643/2b6fe4e656" />
                  <p className="mt-1.5 text-[12px] leading-relaxed text-ink-subtle">
                    Pega el enlace <strong className="font-semibold">entero</strong>. En un vídeo privado el trozo de
                    después de la barra es la llave: sin él el vídeo no se abre.
                  </p></div>
                <div><label className={etiqueta} htmlFor={`nm-${s.id}`}>Minutos (opcional)</label>
                  <input id={`nm-${s.id}`} type="number" min={1} max={600} className={entrada} {...campo("minutes")} /></div>
                <div><label className={etiqueta} htmlFor={`nd-${s.id}`}>De qué va (opcional)</label>
                  <textarea id={`nd-${s.id}`} rows={3} className={entrada} {...campo("description")} /></div>
                <div className="flex items-center gap-3">
                  <button type="button" disabled={ocupado} className="btn-brand text-sm px-5 py-2.5"
                    onClick={() => llamar("POST", { video: { section_id: s.id, title: campos.title, url: campos.url, minutes: campos.minutes, description: campos.description } })}>
                    Añadir el vídeo
                  </button>
                  <button type="button" className="text-[13px] font-semibold text-ink-muted" onClick={() => setAbierto(null)}>Cancelar</button>
                </div>
              </div>
            ) : (
              <div className="border-t border-line px-4 py-3">
                <button type="button" disabled={ocupado} className="text-[13px] font-bold text-brand"
                  onClick={() => { setAbierto(`video:${s.id}`); setCampos({ ...vacío }); }}>
                  + Añadir un vídeo aquí
                </button>
              </div>
            )}
          </div>
        );
      })}

      {abierto === "nuevo-modulo" ? (
        <div className="card-dark !transform-none flex flex-col gap-3">
          <h2 className="text-[15px] font-bold text-ink">Nuevo módulo</h2>
          <div><label className={etiqueta} htmlFor="ns-t">Título</label>
            {/* Sin número delante: el número lo pone la pantalla sola, y
                escribirlo aquí sale «2 · 2 · Camino al objetivo». */}
            <input id="ns-t" className={entrada} {...campo("title")} placeholder="Camino al objetivo" /></div>
          <div><label className={etiqueta} htmlFor="ns-d">De qué va (opcional)</label>
            <textarea id="ns-d" rows={2} className={entrada} {...campo("description")} /></div>
          <div><label className={etiqueta} htmlFor="ns-w">Se abre en la semana (vacío = desde el primer día)</label>
            <input id="ns-w" type="number" min={2} max={52} className={entrada} {...campo("unlock_week")} />
            <p className="mt-1.5 text-[12px] leading-relaxed text-ink-subtle">
              Sirve para no soltarle las doce semanas el primer día. No es una cerradura de verdad: lo que
              impide que un vídeo se reenvíe lo tiene que hacer Vimeo.
            </p></div>
          <div className="flex items-center gap-3">
            <button type="button" disabled={ocupado} className="btn-brand text-sm px-5 py-2.5"
              onClick={() => llamar("POST", { modulo: { title: campos.title, description: campos.description, unlock_week: campos.unlock_week } })}>
              Crear el módulo
            </button>
            <button type="button" className="text-[13px] font-semibold text-ink-muted" onClick={() => setAbierto(null)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <button type="button" disabled={ocupado} className="btn-outline self-start text-sm px-5 py-2.5"
          onClick={() => { setAbierto("nuevo-modulo"); setCampos({ ...vacío }); }}>
          + Nuevo módulo
        </button>
      )}
    </div>
  );
}
