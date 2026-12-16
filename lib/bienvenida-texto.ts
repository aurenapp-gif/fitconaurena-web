/**
 * EL TEXTO DEL PLAN DE ACCIÓN QUE RECIBE UNA CLIENTA NUEVA.
 *
 * Está aquí, aparte del PDF y aparte del correo, por una razón: son las
 * palabras de la coach, no una plantilla. El PDF las maqueta y el correo
 * resume las mismas; si estuvieran copiadas en los dos sitios, el día que
 * cambie una frase cambiaría en uno solo.
 *
 * NO SE TOCA LA REDACCIÓN. Viene de su documento «BIENVENIDA A LA GRAN FAMILIA
 * FITCON®» y se reproduce palabra por palabra. Lo que cambia es la forma.
 *
 * Los pasos 3, 4 y 5 nombran módulos de la formación —Onboarding, Camino al
 * objetivo, Procesos— y el 6 el bloque de Extras. Son los mismos que existen
 * en `training_sections`: si ahí se renombra uno, aquí hay que decirlo igual o
 * le estaremos mandando a un sitio que no encuentra.
 */

/** Un trozo del cuerpo de un paso: un párrafo, o un punto de una lista. */
export type Linea = { tipo: "p"; texto: string } | { tipo: "li"; fuerte: string; texto: string };

export type Paso = { n: number; titulo: string; cuerpo: Linea[] };

export const ENCABEZADO = "BIENVENIDA A LA GRAN FAMILIA FITCON®";

export const APERTURA: string[] = [
  "No todo el mundo tiene el coraje y la valentía de tomar la decisión de cambiar aquello que no le gusta de su vida. Tú has decidido dar ese paso y eso ya te diferencia del 99% de las personas que siguen esperando el momento perfecto para empezar.",
];

export const ENHORABUENA = "¡ENHORABUENA!";

export const APERTURA_2: string[] = [
  "Hoy comienza una nueva etapa para ti. Y quiero que tengas algo muy claro desde el principio: no estás aquí simplemente para seguir una dieta o hacer ejercicio. Estás aquí para construir una versión de ti misma de la que te sientas orgullosa.",
];

export const PLAN_TITULO = "TU PRIMER PLAN DE ACCIÓN";

export const PLAN_ENTRADA: string[] = [
  "En las próximas líneas encontrarás los primeros pasos que tendrás que seguir dentro del programa.",
  "Quiero que tengas claro qué debes hacer, en qué orden y qué esperamos de ti en cada momento. Nuestro objetivo es que desde el primer día tengas un camino organizado, sepas cómo funciona FITCON® y podamos empezar a trabajar juntas hacia el objetivo que nos hemos marcado.",
  "Estos son tus primeros pasos:",
];

export const PASOS: Paso[] = [
  {
    n: 1,
    titulo: "COMPLETA TU CUESTIONARIO INICIAL",
    cuerpo: [
      { tipo: "p", texto: "Accede a tu perfil y rellena el cuestionario con toda tu información personal, antecedentes, hábitos, horarios, preferencias y cualquier detalle que consideres importante." },
      { tipo: "p", texto: "Te pido que seas lo más minuciosa posible y que no dejes ninguna pregunta sin responder." },
      { tipo: "p", texto: "¿Por qué es tan importante? Porque la información que nos proporciones será nuestra principal herramienta para conocerte, entender tu situación actual y diseñar una estrategia adaptada a ti, a tus necesidades y a tu estilo de vida." },
      { tipo: "p", texto: "Cuanta más información tengamos, mejores decisiones podremos tomar." },
      { tipo: "p", texto: "Si tienes cualquier duda durante el proceso, puedes consultarnos a través del grupo." },
    ],
  },
  {
    n: 2,
    titulo: "SUBE TU PRIMERA REVISIÓN",
    cuerpo: [
      { tipo: "p", texto: "Este será nuestro punto de partida. Necesitamos conocer tu situación actual para poder medir tus avances y valorar la evolución a lo largo del programa." },
      { tipo: "p", texto: "En esta primera revisión tendrás que adjuntar:" },
      { tipo: "li", fuerte: "Peso en ayunas:", texto: "nada más levantarte, después de ir al baño y antes de comer o beber." },
      { tipo: "li", fuerte: "Medidas corporales:", texto: "siguiendo las indicaciones que encontrarás en el apartado de revisión." },
      { tipo: "li", fuerte: "Fotografías de seguimiento:", texto: "son opcionales, pero muy recomendables. Nos permitirán valorar cambios físicos que muchas veces no se reflejan en la báscula y comparar tu evolución en las diferentes etapas del programa." },
      { tipo: "p", texto: "Recuerda: no buscamos juzgar tu punto de partida, sino tener una referencia objetiva desde la que empezar a trabajar." },
    ],
  },
  {
    n: 3,
    titulo: "VISUALIZA EL MÓDULO DE ONBOARDING",
    cuerpo: [
      { tipo: "p", texto: "Entra en el apartado de formación y visualiza el módulo de onboarding." },
      { tipo: "p", texto: "Aquí conocerás cómo funciona el programa, cómo está organizado y cuáles son las herramientas que tendrás a tu disposición." },
      { tipo: "p", texto: "Es importante que lo veas antes de continuar para que sepas cómo sacar el máximo partido a FITCON®." },
    ],
  },
  {
    n: 4,
    titulo: "VISUALIZA EL MÓDULO «CAMINO AL OBJETIVO»",
    cuerpo: [
      { tipo: "p", texto: "En este módulo empezarás a entender la filosofía y los principios que nos van a acompañar durante el proceso." },
      { tipo: "p", texto: "Quiero que comprendas que conseguir resultados no consiste únicamente en hacer las cosas bien durante unos días, sino en aprender a construir hábitos que puedas mantener en el tiempo." },
    ],
  },
  {
    n: 5,
    titulo: "VISUALIZA EL MÓDULO «PROCESOS»",
    cuerpo: [
      { tipo: "p", texto: "Aquí conocerás los procesos y las pautas que tendrás que seguir para trabajar de forma organizada durante el programa." },
      { tipo: "p", texto: "Presta atención a las indicaciones, porque entender cómo funciona cada proceso te ayudará a tener una experiencia mucho más sencilla y a evitar errores innecesarios." },
    ],
  },
  {
    n: 6,
    titulo: "COMPLETA EL BLOQUE 3: EXTRAS",
    cuerpo: [
      { tipo: "p", texto: "Por último, accede al bloque de extras y revisa todo el contenido que encontrarás en él." },
      { tipo: "p", texto: "Son recursos complementarios que te ayudarán a ampliar tus conocimientos y a sacar todavía más partido a todo lo que FITCON® pone a tu disposición." },
    ],
  },
];

export const CIERRE_TITULO = "UNA ÚLTIMA COSA QUE QUIERO QUE RECUERDES...";

export const CIERRE_ANTES: string[] = [
  "No espero que seas la persona más perfecta del mundo. Tampoco espero que hagas absolutamente todo bien desde el primer día.",
  "Lo que sí espero es que tengas el compromiso de mejorar.",
  "Quiero que durante este proceso trabajemos no solamente para conseguir un cambio físico, sino también para que te conviertas en una mujer más segura, fuerte y orgullosa de sí misma.",
  "Una mujer que se siente cómoda con su cuerpo, que vuelve a disfrutar de su imagen y que es capaz de cuidarse sin tener que renunciar a su vida, a su familia o a sus responsabilidades.",
  "Y para conseguirlo, habrá algo que tendremos que trabajar constantemente: la persona en la que quieres convertirte.",
  "Porque hay algo que quiero que grabes en tu mente:",
];

/** La frase que va destacada: es el centro del mensaje, no un adorno. */
export const CITA =
  "Para convertirte en la persona que deseas ser, primero tienes que empezar a comportarte como ella, incluso antes de haber alcanzado tus objetivos.";

export const CIERRE_DESPUES: string[] = [
  "Cada pequeña decisión, cada hábito que repites y cada compromiso que cumples contigo misma van construyendo esa nueva versión de ti.",
  "No necesitas cambiarlo todo mañana. Necesitas empezar, avanzar y ser constante.",
];

export const CIERRE_FUERTE =
  "Nosotros estaremos a tu lado para guiarte, acompañarte y ayudarte a encontrar el camino. Pero el primer paso ya lo has dado tú.";

export const CIERRE_ULTIMA = "Ahora vamos a por el resto.";

export const DESPEDIDA_1 = "BIENVENIDA A FITCON®.";
export const DESPEDIDA_2 = "¡EMPEZAMOS!";
