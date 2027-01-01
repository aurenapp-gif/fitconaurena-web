/**
 * Contratos firmables por la clienta (firma electrónica simple, eIDAS).
 *
 * Modelo:
 *  - `contract_templates`: la coach sube varias plantillas (por ejemplo,
 *    contratos por precio 1197/1497/1897) y el ANEXO DE SALUD, común a todas.
 *  - `contract_assignments`: por cada clienta, qué plantillas debe firmar. El
 *    contrato lo elige la coach al dar de alta; el anexo se asigna a todas.
 *  - `contract_signatures`: firma emitida sobre una asignación concreta. Guarda
 *    el trazo, los campos rellenados por la clienta (DNI, dirección, teléfono,
 *    datos de salud…), IP, navegador, fecha/hora y el PDF firmado final.
 */

/** Bucket privado de Storage: plantillas, firmas y PDFs firmados. */
export const CONTRACT_BUCKET = "contratos";

/** Tipos de plantilla que sabemos manejar. */
export type ContractKind = "contrato" | "anexo_salud";

/** Plantilla vigente (varias por tipo son válidas). */
export type ContractTemplate = {
  id: string;
  title: string;
  kind: ContractKind;
  file_path: string;
  version: number;
  active: boolean;
  created_at: string;
  updated_at: string;
};

/** Asignación de una plantilla a una clienta. */
export type ContractAssignment = {
  id: string;
  member_email: string;
  template_id: string;
  status: "pendiente" | "firmado";
  assigned_by: string | null;
  assigned_at: string;
  signed_at: string | null;
};

/** Firma emitida por la clienta sobre una asignación. */
export type ContractSignature = {
  id: string;
  member_email: string;
  version: number | null;
  template_id: string | null;
  assignment_id: string | null;
  signer_name: string;
  signature_path: string | null;
  signed_pdf_path: string | null;
  field_values: Record<string, unknown> | null;
  ip: string | null;
  user_agent: string | null;
  signed_at: string;
};

/** Tipo de un campo del formulario dentro de un contrato. */
export type FieldType = "text" | "date" | "tel" | "yesno" | "textarea" | "checkbox" | "radio" | "multi";

export type FieldOption = {
  value: string;
  label: string;
  /** Texto largo bajo la etiqueta (el literal legal de la opción). */
  detalle?: string;
  /** Se pinta con más peso visual. */
  destacar?: boolean;
};

export type ContractField = {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  hint?: string;
  options?: FieldOption[];
  /**
   * Obligatorio SOLO si otro campo tiene uno de estos valores. También decide
   * si el campo se ENSEÑA: lo que no aplica no se pregunta.
   */
  requiredIf?: { key: string; value: string | string[] };
  /** Para los campos de texto con formato propio (día de cargo, NIF). */
  placeholder?: string;
  /**
   * Mínimo de caracteres. Por defecto 2, que vale para un nombre o una calle
   * pero NO para el día de cargo: «5» es una respuesta perfectamente válida y
   * la regla general la rechazaba.
   */
  minLen?: number;
}

/** ¿El valor de `requiredIf` encaja con lo que hay ahora mismo? */
export function encaja(cond: { key: string; value: string | string[] }, values: Record<string, unknown>): boolean {
  const actual = String(values[cond.key] ?? "");
  return Array.isArray(cond.value) ? cond.value.includes(actual) : actual === cond.value;
};

/**
 * ANEXO II-A — ELECCIÓN SOBRE EL INICIO DEL SERVICIO
 *
 * Es el bloque que faltaba y por el que los contratos firmados hasta ahora no
 * protegen nada: sin la petición expresa de inicio inmediato y sin el
 * reconocimiento de pérdida del derecho, la clienta conserva catorce días para
 * pedir el 100 % del importe.
 *
 * Son DOS consentimientos jurídicamente distintos y van en dos controles
 * separados a propósito. Fundirlos en uno, o meterlos dentro de un «acepto los
 * términos» genérico, los invalida.
 *
 * Nada viene preseleccionado. El TJUE lo dejó claro en Planet49 (C-673/17):
 * una casilla marcada de fábrica no es consentimiento. Tiene que ser un clic.
 */
export const OPCION_INMEDIATO = "inmediato";
export const OPCION_DIFERIDO = "diferido";

/** Días naturales de derecho de desistimiento. */
export const DIAS_DESISTIMIENTO = 14;

export const INICIO_FIELDS: ContractField[] = [
  {
    key: "inicio_servicio",
    label: "¿Cuándo quieres empezar?",
    type: "radio",
    required: true,
    hint: `Tienes ${DIAS_DESISTIMIENTO} días naturales para desistir del contrato sin dar explicaciones. Elige una de las dos opciones.`,
    options: [
      {
        value: OPCION_INMEDIATO,
        label: "Quiero empezar ya",
        detalle:
          "Solicito EXPRESAMENTE que la prestación del servicio y el suministro íntegro de los contenidos digitales y del acceso a la plataforma comiencen de forma inmediata, antes de que finalice el plazo de catorce días.",
        destacar: true,
      },
      {
        value: OPCION_DIFERIDO,
        label: "Prefiero esperar",
        detalle:
          "El servicio comenzará una vez transcurrido el plazo de catorce días naturales, conservando íntegro mi derecho de libre resolución durante dicho plazo.",
      },
    ],
  },
  {
    key: "reconoce_perdida",
    label:
      "RECONOZCO Y ACEPTO que, una vez suministrados los contenidos digitales y habilitado el acceso a la plataforma, PIERDO MI DERECHO DE LIBRE RESOLUCIÓN respecto de ellos; y que, si desisto tras haber comenzado la prestación, deberé abonar el importe proporcional al servicio ya prestado conforme a la ponderación de valor del Anexo III-B.",
    type: "checkbox",
    requiredIf: { key: "inicio_servicio", value: OPCION_INMEDIATO },
  },
];

/**
 * FORMA DE PAGO — ANEXO III
 *
 * EL AGUJERO QUE TAPA. El contrato en PDF tiene tres casillas de forma de pago
 * —pago único, financiación con entidad tercera, pago en cuotas— y un hueco
 * para el día de cargo. La app nunca las rellenaba: los 42 contratos firmados
 * hasta ahora salieron con esa parte EN BLANCO. Un contrato sin forma de pago
 * marcada no dice cómo ni cuándo se paga, que es justo lo que hay que acreditar
 * cuando alguien deja de pagar.
 *
 * El importe NO se pregunta: va impreso en el propio contrato (cada plantilla
 * es de un precio) y preguntarlo solo abriría la puerta a que no coincidan.
 */
export const PAGO_UNICO = "unico";
export const PAGO_FINANCIACION = "financiacion";
export const PAGO_CUOTAS = "cuotas";

/** Día de cargo como máximo el 28: el 29, 30 y 31 no existen todos los meses. */
export const DIA_CARGO_MAX = 28;

export const PAGO_FIELDS: ContractField[] = [
  {
    key: "forma_pago",
    label: "¿Cómo vas a pagar el programa?",
    type: "radio",
    required: true,
    hint: "El importe y las condiciones de cada opción están en el Anexo III del contrato que tienes arriba.",
    options: [
      { value: PAGO_UNICO, label: "Pago único", detalle: "Un solo pago por el importe íntegro del programa." },
      { value: PAGO_FINANCIACION, label: "Financiación con entidad tercera", detalle: "La financiación se contrata con la entidad, no con FITCON; el programa se abona íntegro por esa vía." },
      { value: PAGO_CUOTAS, label: "Pago en cuotas", detalle: "Cuotas mensuales según el Anexo III, cargadas el mismo día de cada mes." },
    ],
  },
  {
    key: "dia_cargo",
    label: "Día del mes en que se te cargará la cuota",
    type: "text",
    requiredIf: { key: "forma_pago", value: [PAGO_CUOTAS, PAGO_FINANCIACION] },
    hint: `Un número del 1 al ${DIA_CARGO_MAX}`,
    placeholder: "Ej.: 5",
    minLen: 1,
  },
];

/**
 * CONSUMIDORA O PROFESIONAL — ANEXO III
 *
 * No es burocracia: de esto depende que se apliquen o no los catorce días de
 * desistimiento y toda la normativa de consumo. El contrato lo pregunta con dos
 * casillas y la app no lo preguntaba nunca: las 42 firmas tienen
 * `condicion_cliente` a null, con lo que no consta qué régimen se aplicó.
 */
export const CONDICION_CONSUMIDOR = "consumidor";
export const CONDICION_PROFESIONAL = "profesional";

export const CONDICION_FIELDS: ContractField[] = [
  {
    key: "condicion_cliente",
    label: "¿Contratas como particular o como profesional?",
    type: "radio",
    required: true,
    options: [
      {
        value: CONDICION_CONSUMIDOR,
        label: "Como particular (consumidora)",
        detalle: "Contrato para un fin ajeno a mi actividad profesional. Me amparan los derechos de consumo, incluido el de desistimiento.",
        destacar: true,
      },
      {
        value: CONDICION_PROFESIONAL,
        label: "Como profesional o empresa",
        detalle: "Contrato en el marco de mi actividad. No me resulta aplicable la normativa de consumo ni el derecho de desistimiento.",
      },
    ],
  },
  {
    key: "nif_empresa",
    label: "NIF o VAT de la empresa",
    type: "text",
    requiredIf: { key: "condicion_cliente", value: CONDICION_PROFESIONAL },
  },
];

/**
 * DERECHOS DE IMAGEN — ANEXO IV
 *
 * El contrato trae cinco casillas (fotos, testimonio, nombre, solo anónimo, no
 * autorizo) y seis de canales. Ninguna se marcaba. Usar la foto de una clienta
 * sin esa casilla marcada es usarla sin permiso acreditado, y el permiso es
 * justo lo que el anexo existe para recoger.
 *
 * Nada viene preseleccionado, y el «no autorizo» es una opción de primera: una
 * clienta tiene que poder decir que no sin que le cueste más clics que decir
 * que sí.
 */
export const IMAGEN_SI = "si";
export const IMAGEN_ANONIMO = "anonimo";
export const IMAGEN_NO = "no";

export const IMAGEN_FIELDS: ContractField[] = [
  {
    key: "derechos_imagen",
    label: "¿Podemos usar tu imagen o tu testimonio?",
    type: "radio",
    required: true,
    hint: "Decidas lo que decidas, no afecta en nada a tu programa ni a tu seguimiento.",
    options: [
      { value: IMAGEN_SI, label: "Sí, con lo que marque abajo", detalle: "Autorizo los usos que señale a continuación, en los canales que señale." },
      { value: IMAGEN_ANONIMO, label: "Solo de forma anónima", detalle: "Autorizo únicamente el uso anónimo: sin mi cara, sin mi nombre y sin datos que permitan reconocerme." },
      { value: IMAGEN_NO, label: "No autorizo ningún uso", detalle: "No autorizo el uso de mis fotografías, mi testimonio ni mi nombre." },
    ],
  },
  {
    key: "usos_imagen",
    label: "Qué autorizas",
    type: "multi",
    requiredIf: { key: "derechos_imagen", value: IMAGEN_SI },
    options: [
      { value: "fotos", label: "Mis fotografías (antes y después)" },
      { value: "testimonio", label: "Mi testimonio escrito o grabado" },
      { value: "nombre", label: "Que aparezca mi nombre" },
    ],
  },
  {
    key: "canales_imagen",
    label: "En qué canales",
    type: "multi",
    requiredIf: { key: "derechos_imagen", value: IMAGEN_SI },
    options: [
      { value: "instagram", label: "Instagram" },
      { value: "tiktok", label: "TikTok" },
      { value: "youtube", label: "YouTube" },
      { value: "web", label: "Web" },
      { value: "email", label: "Email marketing" },
      { value: "ads", label: "Publicidad de pago" },
    ],
  },
];

/**
 * Campos que la clienta rellena según el tipo de plantilla. Fijos a propósito:
 * son los que aparecen en el contrato original (identificación de las partes)
 * y en el anexo de salud (cribado + declaraciones + consentimiento datos).
 */
export const CONTRACT_FIELDS: ContractField[] = [
  { key: "nombre_completo",  label: "Nombre y apellidos",      type: "text",  required: true },
  { key: "dni",              label: "Documento de identidad",  type: "text",  required: true, hint: "DNI, NIE o pasaporte" },
  { key: "domicilio",        label: "Domicilio",               type: "text",  required: true, hint: "Calle, número, piso" },
  { key: "codigo_postal",    label: "Código postal",           type: "text",  required: true },
  { key: "ciudad",           label: "Ciudad",                  type: "text",  required: true },
  { key: "pais",             label: "País de residencia",      type: "text",  required: true },
  { key: "telefono",         label: "Teléfono",                type: "tel",   required: true },
  { key: "fecha_nacimiento", label: "Fecha de nacimiento",     type: "date",  required: true },
];

export const ANEXO_SALUD_FIELDS: ContractField[] = [
  { key: "nombre_completo",     label: "Nombre y apellidos",             type: "text", required: true },
  { key: "fecha_nacimiento",    label: "Fecha de nacimiento",            type: "date", required: true },
  { key: "emergencia_nombre",   label: "Contacto de emergencia (nombre)", type: "text", required: true },
  { key: "emergencia_telefono", label: "Contacto de emergencia (teléfono)", type: "tel", required: true },

  // Cribado de salud (SÍ/NO)
  { key: "cribado_cardio",      label: "¿Afección cardíaca, hipertensión, diabetes o enfermedad respiratoria?", type: "yesno", required: true },
  { key: "cribado_pecho",       label: "¿Dolor en el pecho, palpitaciones o mareos con el esfuerzo?",           type: "yesno", required: true },
  { key: "cribado_lesiones",    label: "¿Lesiones, dolor articular, hernias, cirugías recientes o limitación?", type: "yesno", required: true },
  { key: "cribado_hormonal",    label: "¿Alteración hormonal, tiroidea o ginecológica? ¿Embarazo o lactancia?", type: "yesno", required: true },
  { key: "cribado_tca",         label: "¿Trastorno de conducta alimentaria (actual o pasado)?",                 type: "yesno", required: true },
  { key: "cribado_psico",       label: "¿Tratamiento psicológico/psiquiátrico o psicofármacos?",                type: "yesno", required: true },
  { key: "cribado_medicacion",  label: "¿Medicación o suplementos habituales, incluidos para el peso?",         type: "yesno", required: true },
  { key: "cribado_alergias",    label: "¿Alergias o intolerancias alimentarias?",                               type: "yesno", required: true },
  { key: "cribado_otras",       label: "¿Otra circunstancia de salud relevante para la coach?",                 type: "yesno", required: true },
  { key: "detalle_afirmativas", label: "Detalle de las respuestas afirmativas (obligatorio si has marcado algún SÍ)", type: "textarea" },

  // Declaraciones y consentimiento (todas obligatorias)
  { key: "decl_veracidad", label: "La información facilitada es completa, veraz y exacta; no he omitido nada relevante.", type: "checkbox", required: true },
  { key: "decl_no_medico", label: "Comprendo que el Programa es asesoramiento y educación; NO es acto médico, diagnóstico ni tratamiento, y NO sustituye la consulta de un profesional sanitario.", type: "checkbox", required: true },
  { key: "decl_valoracion", label: "He sido informada de la recomendación de valoración médica previa y asumo libremente la decisión de iniciar el Programa.", type: "checkbox", required: true },
  { key: "decl_cambios",   label: "Me comprometo a comunicar cualquier cambio en mi salud, medicación, embarazo o lesión, y a detener la actividad y acudir a un profesional ante dolor, mareo o síntoma anómalo.", type: "checkbox", required: true },
  { key: "decl_riesgo",    label: "Comprendo que la actividad física conlleva riesgo inherente de lesión que ninguna pauta elimina por completo; lo asumo voluntariamente y soy responsable de la ejecución técnica y del entorno.", type: "checkbox", required: true },
  { key: "consent_salud",  label: "PRESTO MI CONSENTIMIENTO EXPLÍCITO al tratamiento de mis datos de salud (art. 9.2.a RGPD) con la finalidad de elaboración y seguimiento del Programa.", type: "checkbox", required: true },
];

/** Devuelve los campos que corresponden a un tipo de plantilla.
 *
 * La elección de inicio va SOLO en el contrato: el anexo de salud no la lleva,
 * y pedirla dos veces confundiría a la clienta sobre qué está eligiendo.
 */
export function fieldsFor(kind: ContractKind): ContractField[] {
  if (kind === "anexo_salud") return ANEXO_SALUD_FIELDS;
  /*
   * EL ORDEN IMPORTA, y no es estético.
   *
   * Primero quién es y en qué condición contrata, porque de ser consumidora o
   * profesional depende que tenga o no los catorce días. Luego cuándo empieza,
   * luego cómo paga, y al final la imagen, que es lo único que puede decir que
   * no sin consecuencias.
   */
  return [...CONTRACT_FIELDS, ...CONDICION_FIELDS, ...INICIO_FIELDS, ...PAGO_FIELDS, ...IMAGEN_FIELDS];
}

/* ------------------------------------------------------------------ *
 * COMPROBACIONES DE FORMATO
 *
 * Hasta ahora bastaba con escribir dos caracteres en cualquier hueco. En los
 * 42 contratos firmados eso ha dejado: un DNI con la letra equivocada (ese
 * documento no existe), otro que no es ni DNI ni NIE, y tres códigos postales
 * que no son cinco cifras. Un contrato con un documento de identidad que no
 * existe es un contrato que cuesta mucho más hacer valer.
 * ------------------------------------------------------------------ */

const LETRAS_DNI = "TRWAGMYFPDXBNJZSQVHLCKE";

/**
 * ¿El documento es un DNI o un NIE con la letra correcta?
 *
 * La letra no es decorativa: sale de dividir el número entre 23, así que una
 * errata se detecta sola. Si no tiene forma de DNI ni de NIE se acepta como
 * pasaporte —hay clientas de fuera— pero se le pide un mínimo de seriedad.
 */
export function revisaDocumento(valor: string): string | null {
  const v = valor.trim().toUpperCase().replace(/[\s-]/g, "");
  if (!v) return "Falta tu documento de identidad.";
  const dni = /^(\d{8})([A-Z])$/.exec(v);
  const nie = /^([XYZ])(\d{7})([A-Z])$/.exec(v);
  if (dni) {
    const esperada = LETRAS_DNI[Number(dni[1]) % 23];
    return dni[2] === esperada ? null : `La letra del DNI no cuadra con el número: debería ser ${esperada}. Revísalo.`;
  }
  if (nie) {
    const prefijo = { X: "0", Y: "1", Z: "2" }[nie[1]] as string;
    const esperada = LETRAS_DNI[Number(prefijo + nie[2]) % 23];
    return nie[3] === esperada ? null : `La letra del NIE no cuadra con el número: debería ser ${esperada}. Revísalo.`;
  }
  // Pasaporte u otro documento extranjero.
  if (/^[A-Z0-9]{5,20}$/.test(v)) return null;
  return "Ese documento no parece un DNI, un NIE ni un pasaporte. Escríbelo sin espacios ni guiones.";
}

/** Edad mínima para obligarse por sí misma. */
export const EDAD_MINIMA = 18;

/**
 * ¿Es mayor de edad el día que firma?
 *
 * Un contrato firmado por una menor es anulable a instancia suya: se puede caer
 * entero, con el servicio ya prestado. Nadie lo comprobaba.
 */
export function revisaMayoriaDeEdad(iso: string, hoy = new Date()): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return "Revisa tu fecha de nacimiento.";
  const nacimiento = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (Number.isNaN(nacimiento)) return "Revisa tu fecha de nacimiento.";
  const limite = Date.UTC(hoy.getUTCFullYear() - EDAD_MINIMA, hoy.getUTCMonth(), hoy.getUTCDate());
  if (nacimiento > limite) return `Para firmar hay que tener ${EDAD_MINIMA} años cumplidos.`;
  const maxima = Date.UTC(hoy.getUTCFullYear() - 100, hoy.getUTCMonth(), hoy.getUTCDate());
  if (nacimiento < maxima) return "Revisa tu fecha de nacimiento.";
  return null;
}

/** Nombres con los que las clientas escriben España. */
const ES = /^(espa(n|ñ)a|spain|es)$/i;

/** En España el código postal son cinco cifras y las dos primeras, una provincia. */
export function revisaCodigoPostal(cp: string, pais: string): string | null {
  const v = cp.trim();
  if (!ES.test(pais.trim())) return v.length >= 3 ? null : "Falta el código postal.";
  if (!/^\d{5}$/.test(v)) return "El código postal español son cinco cifras.";
  const provincia = Number(v.slice(0, 2));
  if (provincia < 1 || provincia > 52) return "Ese código postal no corresponde a ninguna provincia.";
  return null;
}

/** Un teléfono al que se pueda llamar de verdad. */
export function revisaTelefono(tel: string): string | null {
  const digitos = tel.replace(/\D/g, "");
  if (digitos.length < 9) return "El teléfono se queda corto. Escríbelo con el prefijo si es de fuera de España.";
  if (digitos.length > 15) return "Ese teléfono tiene demasiadas cifras.";
  return null;
}

/** El día de cargo de la cuota. */
export function revisaDiaCargo(valor: string): string | null {
  const n = Number(valor.trim());
  if (!Number.isInteger(n) || n < 1 || n > DIA_CARGO_MAX) {
    return `El día de cargo tiene que ser un número del 1 al ${DIA_CARGO_MAX}.`;
  }
  return null;
}

/** ¿Este campo es obligatorio con los valores que hay ahora mismo? */
export function esObligatorio(f: ContractField, values: Record<string, unknown>): boolean {
  if (f.requiredIf) return encaja(f.requiredIf, values);
  return f.required === true;
}

/**
 * Valida TODO lo que llega, campo a campo, y devuelve el primer problema.
 *
 * La usan la pantalla y el servidor, con las mismas reglas: la pantalla para
 * avisar antes de firmar y el servidor porque una pantalla se puede saltar.
 *
 * Además del «está relleno o no», comprueba el FORMATO de lo que importa para
 * hacer valer el contrato: el documento de identidad, la mayoría de edad, el
 * código postal, el teléfono y el día de cargo. Lo que no se comprueba aquí se
 * descubre el día que hay que reclamar, que es el peor día para descubrirlo.
 */
export function validateFields(kind: ContractKind, values: Record<string, unknown>): string | null {
  const fields = fieldsFor(kind);
  const anyYes = fields.some((f) => f.type === "yesno" && String(values[f.key] ?? "").toLowerCase() === "si");
  const texto = (k: string) => String(values[k] ?? "").trim();

  for (const f of fields) {
    const raw = values[f.key];
    // Detalle obligatorio solo si hubo algún SÍ en el cribado
    if (f.key === "detalle_afirmativas") {
      if (anyYes && (typeof raw !== "string" || raw.trim().length < 3)) {
        return "Detalla las respuestas marcadas como SÍ.";
      }
      continue;
    }
    if (!esObligatorio(f, values)) continue;
    if (f.type === "radio") {
      const permitidos = (f.options ?? []).map((o) => o.value);
      if (typeof raw !== "string" || !permitidos.includes(raw)) {
        return `Falta elegir: “${f.label}”.`;
      }
      continue;
    }
    if (f.type === "multi") {
      const permitidos = new Set((f.options ?? []).map((o) => o.value));
      const elegidos = Array.isArray(raw) ? raw.map(String) : [];
      if (elegidos.some((v) => !permitidos.has(v))) return `Hay una opción que no existe en “${f.label}”.`;
      if (elegidos.length === 0) return `Marca al menos una opción en “${f.label}”.`;
      continue;
    }
    if (f.type === "checkbox") {
      if (raw !== true) return `Falta aceptar: “${f.label}”.`;
      continue;
    }
    if (f.type === "yesno") {
      const v = String(raw ?? "").toLowerCase();
      if (v !== "si" && v !== "no") return `Responde SÍ o NO: “${f.label}”.`;
      continue;
    }
    if (typeof raw !== "string" || raw.trim().length < (f.minLen ?? 2)) {
      return `Falta rellenar: “${f.label}”.`;
    }
  }

  // ---- Formato de lo que luego hay que poder usar ----
  if (values.dni !== undefined) {
    const err = revisaDocumento(texto("dni"));
    if (err) return err;
  }
  if (values.fecha_nacimiento !== undefined) {
    const err = revisaMayoriaDeEdad(texto("fecha_nacimiento"));
    if (err) return err;
  }
  if (values.codigo_postal !== undefined) {
    const err = revisaCodigoPostal(texto("codigo_postal"), texto("pais"));
    if (err) return err;
  }
  if (values.telefono !== undefined) {
    const err = revisaTelefono(texto("telefono"));
    if (err) return err;
  }
  if (values.emergencia_telefono !== undefined) {
    const err = revisaTelefono(texto("emergencia_telefono"));
    if (err) return "El teléfono del contacto de emergencia no parece correcto.";
  }

  if (kind === "anexo_salud") return null;

  if (esObligatorio(PAGO_FIELDS[1], values)) {
    const err = revisaDiaCargo(texto("dia_cargo"));
    if (err) return err;
  }

  /*
   * COHERENCIA. Todo lo de abajo comprueba que lo que llega no se contradiga.
   * No es paranoia: si llega una combinación imposible, el envío no viene de la
   * pantalla, y guardar un consentimiento contradictorio es peor que no
   * guardar ninguno, porque parece válido hasta que alguien lo mira de cerca.
   */

  // Anexo II-A: reconocer la pérdida del derecho solo tiene sentido empezando ya.
  if (texto("inicio_servicio") === OPCION_DIFERIDO && values.reconoce_perdida === true) {
    return "La declaración de pérdida del derecho solo se aplica si eliges empezar ya.";
  }

  // Anexo III: el NIF es de la empresa; sin contratar como empresa, sobra.
  if (texto("condicion_cliente") !== CONDICION_PROFESIONAL && texto("nif_empresa")) {
    return "El NIF solo se pide si contratas como profesional o empresa.";
  }

  // Anexo III: el día de cargo es de las cuotas. En el pago único no hay cuota
  // que cargar, así que un día ahí solo puede venir de un envío manipulado.
  if (texto("forma_pago") === PAGO_UNICO && texto("dia_cargo")) {
    return "El día de cargo solo se pide si pagas en cuotas o con financiación.";
  }

  // Anexo IV: usos y canales solo con la autorización marcada.
  const imagen = texto("derechos_imagen");
  if (imagen !== IMAGEN_SI) {
    const usos = Array.isArray(values.usos_imagen) ? values.usos_imagen : [];
    const canales = Array.isArray(values.canales_imagen) ? values.canales_imagen : [];
    if (usos.length || canales.length) {
      return "Los usos y los canales solo se aplican si autorizas el uso de tu imagen.";
    }
  }
  return null;
}

/* ------------------------------------------------------------------ *
 * QUE NO SALGA UN CONTRATO CON HUECOS
 *
 * EL FALLO QUE ARREGLA, y es el más grave de todos los encontrados. El PDF del
 * contrato tiene casillas para la forma de pago, para la condición de
 * consumidora y para los derechos de imagen. La app no sabía rellenarlas, así
 * que las dejaba vacías —y firmaba igual, sin decir nada a nadie—. Así salieron
 * 42 contratos: firmados, con su hora y su IP, y con la parte del dinero en
 * blanco.
 *
 * Lo que fallaba no era una casilla: era que NADIE COMPROBABA EL RESULTADO. Se
 * contaba cuántos campos se habían rellenado y con que fuera más de cero
 * bastaba. Esto comprueba el documento terminado antes de darlo por bueno.
 *
 * Se mira por grupos, no campo a campo, porque en un grupo de opciones lo
 * normal es que casi todas las casillas queden sin marcar: de «consumidora» y
 * «profesional» solo puede ir una, y la otra vacía está bien.
 * ------------------------------------------------------------------ */

/** Grupos de casillas del PDF y cuántas tienen que acabar marcadas. */
export const GRUPOS_CASILLAS: { nombre: string; casillas: string[]; minimo: number; maximo: number }[] = [
  { nombre: "la elección sobre cuándo empieza el servicio", casillas: ["inicio_opcion1", "inicio_opcion2"], minimo: 1, maximo: 1 },
  { nombre: "la forma de pago", casillas: ["pago_unico", "pago_financiacion", "pago_cuotas"], minimo: 1, maximo: 1 },
  { nombre: "si contrata como consumidora o como profesional", casillas: ["condicion_consumidor", "condicion_profesional"], minimo: 1, maximo: 1 },
  { nombre: "los derechos de imagen", casillas: ["img_fotos", "img_testimonio", "img_nombre", "img_anonimo", "img_no_autorizo"], minimo: 1, maximo: 5 },
];

/** Huecos de texto que no pueden quedarse vacíos en un contrato firmado. */
export const TEXTOS_IMPRESCINDIBLES = [
  "nombre_completo", "dni", "domicilio", "pais", "email", "telefono", "fecha_nacimiento", "lugar_fecha",
];

/**
 * Revisa el contrato ya relleno y devuelve lo que ha quedado mal.
 *
 * Solo mira lo que la plantilla TIENE: si un PDF antiguo no trae la casilla de
 * forma de pago, no se le puede exigir. Lo que no se puede consentir es que la
 * traiga y salga vacía.
 */
export function revisaRelleno(opts: {
  /** Nombres de campo que existen en la plantilla. */
  presentes: Set<string>;
  /** Textos que se han escrito, ya filtrados los vacíos. */
  textos: Set<string>;
  /** Casillas que se han marcado. */
  casillas: Set<string>;
}): string[] {
  const fallos: string[] = [];
  for (const g of GRUPOS_CASILLAS) {
    const existen = g.casillas.filter((c) => opts.presentes.has(c));
    if (existen.length === 0) continue; // esta plantilla no lleva ese bloque
    const marcadas = existen.filter((c) => opts.casillas.has(c)).length;
    if (marcadas < g.minimo) fallos.push(`falta ${g.nombre}`);
    else if (marcadas > g.maximo) fallos.push(`hay más de una opción marcada en ${g.nombre}`);
  }
  for (const k of TEXTOS_IMPRESCINDIBLES) {
    if (opts.presentes.has(k) && !opts.textos.has(k)) fallos.push(`falta el dato “${k}”`);
  }
  return fallos;
}

/* ------------------------------------------------------------------ *
 * QUÉ LE FALTA A UN CONTRATO YA FIRMADO
 *
 * Los contratos firmados antes de enero de 2027 salieron sin forma de pago,
 * sin condición de consumidora y sin derechos de imagen, y seis de ellos sin
 * la elección del Anexo II-A. Eso ya no se puede cambiar —están firmados—,
 * pero sí se puede SABER cuáles son, que es la diferencia entre enterarse hoy
 * y enterarse el día que haya que reclamar.
 *
 * Se mira la fila guardada, no el PDF: es lo que se puede consultar de golpe
 * para las 42, y es lo que la coach ve en su pantalla de contratos.
 * ------------------------------------------------------------------ */

/** Lo que se necesita de una firma para poder revisarla. */
export type FirmaRevisable = {
  inicio_servicio?: string | null;
  reconoce_perdida?: boolean | null;
  condicion_cliente?: string | null;
  forma_pago?: string | null;
  derechos_imagen?: string | null;
  relleno_en_sitio?: boolean | null;
  field_values?: Record<string, unknown> | null;
};

/**
 * Las pegas de un contrato firmado, en cristiano y de la más grave a la menos.
 * Vacío = no se le ve ninguna.
 *
 * El orden no es casual: primero lo que puede costar el importe entero, luego
 * lo que complica cobrar, y al final lo que complica usar su imagen.
 */
export function pegasDeFirma(s: FirmaRevisable): string[] {
  const pegas: string[] = [];

  // Lo más caro: sin petición expresa de inicio, conserva los catorce días
  // enteros y el derecho a que se le devuelva el 100 % con el servicio dado.
  if (!s.inicio_servicio) {
    pegas.push("No consta cuándo pidió empezar: conserva los 14 días de desistimiento.");
  } else if (s.inicio_servicio === OPCION_INMEDIATO && s.reconoce_perdida !== true) {
    pegas.push("Empezó de inmediato sin reconocer la pérdida del derecho de desistimiento.");
  }

  if (!s.forma_pago) pegas.push("No consta cómo se paga: el contrato salió con la forma de pago en blanco.");
  if (!s.condicion_cliente) pegas.push("No consta si firmó como consumidora o como profesional.");
  if (!s.derechos_imagen) pegas.push("No consta si autoriza el uso de su imagen.");

  const dni = typeof s.field_values?.dni === "string" ? s.field_values.dni : "";
  if (dni && revisaDocumento(dni)) pegas.push("El documento de identidad no cuadra: revísalo antes de reclamar nada.");

  if (s.relleno_en_sitio === false) {
    pegas.push("Los datos no entraron en los huecos del contrato, sino en una hoja añadida al final.");
  }
  return pegas;
}
