/**
 * Descargar el expediente de una clienta, o el de todas.
 *
 * Son dos enlaces normales, no botones con javascript: una descarga es
 * exactamente para lo que sirve un enlace, y así funciona aunque el script de
 * la página falle. La ruta ya comprueba quién eres con la sesión.
 *
 * El aviso de abajo está escrito a conciencia y no es decorativo. Lo que se
 * baja lleva dentro antecedentes de TCA, embarazos, medicación y diagnósticos:
 * en cuanto el fichero sale de la plataforma deja de estar protegido por ella,
 * y quien lo descarga es responsable de dónde acaba.
 */

export default function ExportarExpedientes({ email }: { email?: string }) {
  const base = "/api/miembros/clientas/exportar";
  const q = email ? `?email=${encodeURIComponent(email)}` : "";
  const sep = email ? "&" : "?";
  const quien = email ? "su expediente" : "el expediente de todas";

  return (
    <div className="card-dark p-6 !transform-none">
      <h2 className="font-bold text-ink mb-1">Llevarte los datos para hacer la pauta</h2>
      <p className="text-sm text-ink-muted mb-4">
        Descarga {quien} con el cuestionario entero, el cribado del anexo de salud, el peso
        registrado y lo que tiene puesto hoy. Lo que falte por contestar sale marcado al final,
        para que no se rellene a ojo.
      </p>

      <div className="flex items-center gap-3 flex-wrap">
        <a href={`${base}${q}`} className="btn-brand text-sm px-5 py-2.5" download>
          Descargar JSON
        </a>
        <a href={`${base}${q}${sep}formato=pdf`} className="btn-outline text-sm px-5 py-2.5" download>
          Descargar PDF
        </a>
        <a href={`${base}${q}${sep}formato=texto`} className="btn-outline text-sm px-5 py-2.5" download>
          Descargar en texto
        </a>
      </div>
      <p className="text-xs text-ink-subtle mt-3">
        El JSON es para dárselo a un programa o a una IA. El PDF es para leerlo o imprimirlo: cada
        clienta empieza en una página nueva y lo que no ha contestado sale en rojo. El texto es para
        pegarlo en una conversación.
      </p>

      <div className="mt-4 rounded-xl bg-warn-soft px-4 py-3">
        <p className="text-xs font-bold text-warn">Esto son datos de salud</p>
        <p className="text-xs text-warn/90 mt-1 leading-relaxed">
          Dentro van antecedentes de trastornos alimentarios, embarazos, medicación y
          diagnósticos. El consentimiento que firmó cada clienta cubre hacer y seguir su programa:
          sirve para eso. En cuanto el fichero sale de aquí ya no lo protege la plataforma, así que
          no lo subas a ningún sitio que no controles y bórralo cuando termines.
        </p>
      </div>
    </div>
  );
}
