import { PAGO_CUOTAS, PAGO_FINANCIACION, PAGO_UNICO } from "@/lib/contract";

/**
 * ADENDA DE IMPAGO
 *
 * EL HUECO QUE TAPA. El contrato decía cuánto se paga y cómo, pero no decía
 * NADA de qué pasa si se deja de pagar: ni plazo para pagar lo atrasado, ni
 * intereses, ni que las cuotas pendientes vencen de golpe, ni que la deuda
 * puede acabar en un fichero de morosidad o en manos de una empresa de recobro.
 * Sin eso, cada impago se reclama empezando de cero y discutiendo las
 * condiciones después de los hechos.
 *
 * POR QUÉ SE LE ENSEÑA ANTES DE FIRMAR, Y NO SOLO EN EL PDF. Imprimir estas
 * cláusulas únicamente en el documento que se genera al final sería papel
 * mojado: nadie queda obligado por lo que no ha podido leer, y un juez lo
 * tumbaría en la primera vista. Por eso el MISMO texto sale en la pantalla,
 * encima de la firma, y en el documento firmado. Lo uno sin lo otro no vale.
 *
 * DEPENDE DE CÓMO PAGUE, porque la deuda no siempre es nuestra:
 *  - pago único y fraccionado cobrado por nosotros: la deuda es de FITCON y se
 *    reclama con todo lo de abajo;
 *  - Sequra: cobra y reclama Sequra con su propio contrato, y aquí lo único que
 *    cabe decir es eso, para no dar a entender que se reclama dos veces.
 *
 * El texto evita caracteres que la tipografía del PDF no sabe escribir (la raya, las
 * comillas tipográficas, el símbolo del euro). Por eso se lee igual en
 * pantalla que en el documento.
 */

export type Clausula = { titulo: string; texto: string };

/** Días naturales para pagar lo atrasado antes de que se reclame. */
export const DIAS_REQUERIMIENTO = 15;

/** Puntos que se suman al interés legal del dinero en la demora. */
export const PUNTOS_DEMORA = 2;

/**
 * El requerimiento previo no es un trámite: es lo que hace LEGAL el resto.
 *
 * Sin un requerimiento de pago por escrito, incluir a alguien en un fichero de
 * morosidad infringe el artículo 20 de la Ley Orgánica 3/2018, y la sanción es
 * bastante mayor que la deuda que se intentaba cobrar. Por eso va el primero y
 * por eso el aviso se guarda.
 */
const REQUERIMIENTO: Clausula = {
  titulo: "Requerimiento previo",
  texto:
    `Antes de reclamar nada, FITCON requerirá de pago a la CLIENTA por escrito, al correo electrónico facilitado en este contrato, concediéndole un plazo de ${DIAS_REQUERIMIENTO} días naturales para abonar la cantidad adeudada. Ese requerimiento es condición previa de todo lo que sigue.`,
};

const INTERESES: Clausula = {
  titulo: "Intereses de demora",
  texto:
    `Las cantidades impagadas devengarán, desde su respectivo vencimiento y hasta su completo pago, el interés legal del dinero incrementado en ${PUNTOS_DEMORA} puntos porcentuales.`,
};

const SUSPENSION: Clausula = {
  titulo: "Suspensión del acceso",
  texto:
    "FITCON podrá suspender el acceso a la plataforma y a los servicios mientras persista el impago. La suspensión no libera a la CLIENTA del pago de la totalidad del precio, al haberse suministrado ya los contenidos digitales y haber comenzado la prestación a petición expresa suya.",
};

const JUDICIAL: Clausula = {
  titulo: "Reclamación judicial",
  texto:
    "Transcurrido el plazo del requerimiento sin que conste el pago, FITCON podrá reclamar la deuda por vía judicial, siendo de cuenta de la CLIENTA las costas que se le impongan.",
};

const MOROSIDAD: Clausula = {
  titulo: "Ficheros de solvencia patrimonial",
  texto:
    "Se informa a la CLIENTA de que, si la deuda resulta cierta, vencida y exigible y no es atendida tras el requerimiento previsto en esta adenda, sus datos podrán ser comunicados a sistemas de información crediticia (entre otros, ASNEF-Equifax o Experian), conforme al artículo 20 de la Ley Orgánica 3/2018 y al artículo 6.1.f) del Reglamento (UE) 2016/679, siendo el interés legítimo del acreedor la base de dicho tratamiento. La CLIENTA será informada de la inclusión dentro de los treinta días naturales siguientes a que se produzca.",
};

const CESION: Clausula = {
  titulo: "Cesión del crédito",
  texto:
    "FITCON podrá ceder el crédito derivado de este contrato a un tercero, incluidas empresas de gestión de cobro, conforme a los artículos 1526 y siguientes del Código Civil, comunicándoselo a la CLIENTA a los efectos del artículo 1527. El cesionario quedará subrogado en los derechos de cobro previstos en esta adenda.",
};

/**
 * Las cláusulas que se le enseñan y se imprimen, según cómo pague.
 *
 * Con una forma de pago desconocida devuelve la lista vacía: antes que imprimir
 * condiciones de impago que no sabemos si le corresponden, mejor ninguna. Y sin
 * forma de pago el contrato ni siquiera llega a firmarse.
 */
export function clausulasImpago(formaPago: string | null | undefined): Clausula[] {
  if (formaPago === PAGO_CUOTAS) {
    return [
      {
        titulo: "Impago de una cuota",
        texto:
          "Cada cuota vence el día indicado en el Anexo III, que es el mismo día de cada mes en que se formalizó el alta. Si ese día no existe en el mes, el cargo se hará el último día del mes. El impago de cualquiera de las cuotas en su fecha faculta a FITCON para reclamar su importe.",
      },
      REQUERIMIENTO,
      {
        titulo: "Vencimiento anticipado",
        texto:
          "Transcurrido el plazo del requerimiento sin que conste el pago, vencerán anticipadamente las cuotas pendientes y la totalidad del precio del Programa será exigible de una sola vez.",
      },
      INTERESES,
      SUSPENSION,
      JUDICIAL,
      MOROSIDAD,
      CESION,
    ];
  }
  if (formaPago === PAGO_UNICO) {
    return [
      {
        titulo: "Impago del precio",
        texto:
          "El precio del Programa se abona en un solo pago, por transferencia o por enlace de pago. Si el pago no consta recibido, o es revocado o devuelto con posterioridad, FITCON podrá reclamar su importe.",
      },
      REQUERIMIENTO,
      INTERESES,
      SUSPENSION,
      JUDICIAL,
      MOROSIDAD,
      CESION,
    ];
  }
  if (formaPago === PAGO_FINANCIACION) {
    return [
      {
        titulo: "Pago financiado con entidad tercera",
        texto:
          "El precio del Programa se financia a través de Sequra. El calendario de pagos, los intereses y la reclamación de los impagos se rigen por el contrato que la CLIENTA suscribe con dicha entidad, que es la acreedora de esas cuotas; FITCON no las cobra ni las reclama.",
      },
      {
        titulo: "Si la financiación decae",
        texto:
          "Si la entidad financiadora anula, revoca o reclama a FITCON el importe anticipado por causa imputable a la CLIENTA, el precio del Programa pasará a ser exigible directamente por FITCON, y le serán de aplicación el requerimiento previo, los intereses de demora, la suspensión del acceso y la reclamación previstos en esta adenda.",
      },
      REQUERIMIENTO,
      INTERESES,
      SUSPENSION,
      JUDICIAL,
      MOROSIDAD,
      CESION,
    ];
  }
  return [];
}

/** Título de la adenda, tal y como aparece en pantalla y en el PDF. */
export const TITULO_IMPAGO = "ADENDA - IMPAGO Y RECLAMACIÓN DE CANTIDAD";

/** La frase que explica qué es esto, encima de las cláusulas. */
export const ENTRADILLA_IMPAGO =
  "Forma parte del contrato que estás firmando y se incorpora al documento firmado. Lee lo que pasa si una cuota o el pago no llegan.";
