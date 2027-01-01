"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FORMAS_PAGO } from "@/lib/contract";

type Tpl = { id: string; title: string };

/**
 * Alta de una clienta nueva. La coach elige aquí mismo qué contrato firmará y
 * CÓMO VA A PAGARLO: al entrar por primera vez, lo primero que hace la clienta
 * es firmar el contrato y el anexo de salud, y hasta que no los firme no pasa
 * de ahí.
 *
 * La forma de pago se elige aquí porque es aquí donde se sabe: el programa ya
 * está vendido. A la clienta no se le pregunta —se le preguntaba, y era un
 * sitio donde lo marcado podía no coincidir con lo que se le cobra—. De aquí va
 * a la casilla del Anexo III de su contrato.
 */
export default function AddClient({ contracts, hasAnexo }: { contracts: Tpl[]; hasAnexo: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [formaPago, setFormaPago] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "ok" | "error">("idle");
  const [msg, setMsg] = useState("");
  // Dirección a la que se acaba de enviar el acceso. Se muestra tal cual para
  // que una errata al teclear se vea: es la causa más habitual de "no le ha
  // llegado el correo", y desde el formulario en blanco no hay forma de notarla.
  const [enviadoA, setEnviadoA] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (status === "loading") return;
    setStatus("loading");
    setMsg("");
    try {
      const res = await fetch("/api/miembros/clientas/alta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, templateId: templateId || undefined, formaPago: formaPago || undefined }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus("error");
        setMsg(d.error ?? "No se pudo dar de alta.");
        return;
      }
      setStatus("ok");
      setMsg(d.warning ?? (templateId
        ? "Alta hecha, contrato asignado y correo de acceso enviado ✓"
        : "Alta hecha y correo de acceso enviado ✓"));
      setEnviadoA(d.emailEnviado ? (d.email ?? email) : "");
      setEmail("");
      setName("");
      setTemplateId("");
      setFormaPago("");
      router.refresh();
    } catch {
      setStatus("error");
      setMsg("Error de conexión.");
    }
  }

  const cls = "rounded-xl border border-line bg-page px-4 py-3 text-sm text-ink placeholder:text-ink-subtle outline-none focus:border-brand";

  return (
    <form onSubmit={submit} className="card-dark p-5 !transform-none border-brand/30 mb-6">
      <h3 className="font-bold text-ink mb-3">Añadir clienta</h3>
      <div className="flex gap-3 flex-wrap">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email de la clienta" className={`${cls} flex-1 min-w-[200px]`} />
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="nombre (opcional)" className={cls} />
      </div>

      <div className="flex gap-3 flex-wrap mt-3">
        <select
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          aria-label="Contrato que tendrá que firmar"
          className={`${cls} flex-1 min-w-[220px]`}
        >
          <option value="">— Contrato que firmará (opcional) —</option>
          {contracts.map((c) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
      </div>

      {/* La forma de pago solo tiene sentido si va a firmar un contrato. */}
      {templateId && (
        <div className="mt-3">
          <label className="block text-xs text-ink-muted mb-1.5">¿Cómo va a pagar?</label>
          <div className="flex flex-col gap-2">
            {FORMAS_PAGO.map((f) => (
              <label
                key={f.value}
                className={`flex gap-3 items-start rounded-xl border px-4 py-3 cursor-pointer transition-colors ${formaPago === f.value ? "border-brand bg-brand/5" : "border-line bg-page hover:border-brand/40"}`}
              >
                <input
                  type="radio"
                  name="forma-pago-alta"
                  value={f.value}
                  checked={formaPago === f.value}
                  onChange={() => setFormaPago(f.value)}
                  className="mt-0.5 accent-brand shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-ink">{f.label}</span>
                  <span className="block text-xs text-ink-muted mt-0.5">{f.detalle}</span>
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-3 flex-wrap mt-3">
        <button type="submit" disabled={status === "loading" || (!!templateId && !formaPago)} className="btn-brand text-sm px-6 py-3 disabled:opacity-60 disabled:cursor-not-allowed">
          {status === "loading" ? "Dando de alta…" : "Dar de alta + enviar acceso"}
        </button>
      </div>

      {msg && <p className={`text-sm mt-3 ${status === "error" ? "text-danger" : "text-brand"}`}>{msg}</p>}
      {enviadoA && (
        <div className="mt-2 rounded-xl border border-line bg-page px-4 py-3">
          <p className="text-xs text-ink-muted">
            Enviado a <strong className="text-ink break-all">{enviadoA}</strong>
          </p>
          <p className="text-[11px] text-ink-subtle mt-1">
            Comprueba que la dirección es exactamente la suya, letra por letra. Si sobra o falta una
            letra el correo no llega a ningún sitio y no hay forma de saberlo. Dile también que mire
            en spam o correo no deseado la primera vez.
          </p>
        </div>
      )}
      <p className="text-xs text-ink-subtle mt-2">
        Recibe un email de bienvenida con su enlace de acceso. Si eliges contrato, lo primero que hará al entrar será firmarlo
        {hasAnexo ? " junto con el anexo de salud" : ""} antes de poder usar la app.
      </p>
      {contracts.length === 0 && (
        <p className="text-xs text-warn mt-1">No hay plantillas de contrato subidas todavía. Súbelas desde el Panel de la coach.</p>
      )}
    </form>
  );
}
