/**
 * Hand-written content of the demo business "Estudio Olivo" (fictional hair
 * and beauty salon in Russafa, Valencia). Everything here is invented: the
 * business, its team, its customers' names, its legal data and its reviews.
 * Only the local demo seed (`seed-demo.ts`) reads this file; the app never
 * does, so nothing here is hardcoded per tenant in the product.
 */

/** Weekday keys of `Tenant.businessHours` / `Resource.workingHours`. */
export type WeekdayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export type DayWindow = {
  open: string;
  close: string;
};

export type WeekHours = Record<WeekdayKey, DayWindow | null>;

/** Customer families: they decide which services a customer books and how often they come back. */
export type CustomerProfile = "hair" | "groom" | "beauty";

export interface DemoStaff {
  key: string;
  name: string;
  kind: "PERSON" | "SPACE";
  role: string;
  bio: string;
  photo: string;
  /** `null` = the business hours. */
  workingHours: WeekHours | null;
  /** How full this agenda tends to be, relative to the busiest member of the team. */
  load: number;
  /** Optional login linked to this resource. */
  operator: { email: string; displayName: string; role: "TENANT_ADMIN" | "TENANT_STAFF" } | null;
}

export interface DemoService {
  key: string;
  name: string;
  durationMin: number;
  /** Current price, in euros. */
  price: number;
  /** Price before the September increase, when there was one. */
  priceBeforeSeptember: number | null;
  description: string;
  /** One line for the public page (`landing.serviceDescriptions`). */
  shortText: string;
  photo: string | null;
  staff: string[];
  profile: CustomerProfile;
  /** Relative demand within its profile. */
  weight: number;
  /** Demand multiplier per month (1 = January ... 12 = December); missing months are 1. */
  season?: Partial<Record<number, number>>;
}

export interface DemoProduct {
  key: string;
  name: string;
  description: string;
  price: number;
  photo: string;
  profiles: CustomerProfile[];
  weight: number;
}

export const DEMO_SLUG = "estudio-olivo";

/** Unsplash photos (free licence). Kept in one place so a broken link is a one-line change. */
const unsplash = (id: string, width = 1200): string =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;

export const DEMO_PHOTOS = {
  cover: unsplash("photo-1560066984-138dadb4c035", 1800),
  about: unsplash("photo-1600948836101-f9ffda59d250"),
  gallery: [
    { url: unsplash("photo-1521590832167-7bcbfaa6381f"), alt: "Puestos de trabajo del salón con luz natural" },
    { url: unsplash("photo-1562322140-8baeececf3df"), alt: "Aplicación de color con pincel" },
    { url: unsplash("photo-1522337360788-8b13dee7a37e"), alt: "Peinado terminado frente al espejo" },
    { url: unsplash("photo-1503951914875-452162b0f3f1"), alt: "Arreglo de barba a navaja" },
    { url: unsplash("photo-1604654894610-df63bc536371"), alt: "Manicura semipermanente en tono nude" },
    { url: unsplash("photo-1570172619644-dfd03ed5d881"), alt: "Cabina de tratamientos faciales" },
  ],
  lucia: unsplash("photo-1494790108377-be9c29b29330", 800),
  marcos: unsplash("photo-1507003211169-0a1dd7228f2d", 800),
  nerea: unsplash("photo-1438761681033-6461ffad8d80", 800),
  irene: unsplash("photo-1544005313-94ddf0286df2", 800),
  cabina: unsplash("photo-1570172619644-dfd03ed5d881", 800),
  serviceColor: unsplash("photo-1562322140-8baeececf3df", 900),
  serviceBalayage: unsplash("photo-1522337360788-8b13dee7a37e", 900),
  serviceBarber: unsplash("photo-1503951914875-452162b0f3f1", 900),
  serviceNails: unsplash("photo-1604654894610-df63bc536371", 900),
  serviceFacial: unsplash("photo-1570172619644-dfd03ed5d881", 900),
  productBottles: unsplash("photo-1526947425960-945c6e72858f", 900),
  productSkincare: unsplash("photo-1556228578-8c89e6adf883", 900),
  productSerum: unsplash("photo-1620916566398-39f1143ab7be", 900),
} as const;

const closedSunMon = { mon: null, sun: null } as const;

export const DEMO_BUSINESS = {
  name: "Estudio Olivo",
  slug: DEMO_SLUG,
  timezone: "Europe/Madrid",
  currencyCode: "EUR",
  primaryColor: "#5B6B3A",
  secondaryColor: "#5B6B3A",
  siteBackground: "#F7F4EE",
  mood: "editorial",
  /** The bot's number (`Tenant.whatsappNumber`); invented. */
  whatsappNumber: "+34600000000",
  businessHours: {
    ...closedSunMon,
    tue: { open: "09:30", close: "20:00" },
    wed: { open: "09:30", close: "20:00" },
    thu: { open: "09:30", close: "20:00" },
    fri: { open: "09:30", close: "20:00" },
    sat: { open: "09:00", close: "14:30" },
  } satisfies WeekHours,
  legal: {
    legalName: "Estudio Olivo Peluquería y Estética, S.L.",
    taxId: "B00000000",
    address: "Carrer de Russafa (número ficticio), 46006 València",
    contactEmail: "privacidad@estudio-olivo.example",
  },
} as const;

export const DEMO_STAFF: DemoStaff[] = [
  {
    key: "lucia",
    name: "Lucía Ferrer",
    kind: "PERSON",
    role: "Fundadora y colorista",
    bio: "Abrió Estudio Olivo en 2019 después de diez años en salones de Madrid y Valencia. Se ocupa del color: mechas, balayage y correcciones. Trabaja con fórmulas apuntadas en tu ficha para que el tono salga igual cada vez.",
    photo: DEMO_PHOTOS.lucia,
    workingHours: {
      ...closedSunMon,
      tue: { open: "09:30", close: "18:00" },
      wed: { open: "09:30", close: "18:00" },
      thu: { open: "09:30", close: "18:00" },
      fri: { open: "09:30", close: "18:00" },
      sat: { open: "09:00", close: "14:30" },
    },
    load: 0.92,
    operator: { email: "lucia@estudio-olivo.example", displayName: "Lucía Ferrer", role: "TENANT_ADMIN" },
  },
  {
    key: "marcos",
    name: "Marcos Ibáñez",
    kind: "PERSON",
    role: "Estilista y barbero",
    bio: "Cortes masculinos, degradados y barba a navaja con toalla caliente. También corta a los peques de la casa sin prisas.",
    photo: DEMO_PHOTOS.marcos,
    workingHours: {
      ...closedSunMon,
      tue: { open: "10:00", close: "20:00" },
      wed: { open: "10:00", close: "20:00" },
      thu: { open: "10:00", close: "20:00" },
      fri: { open: "10:00", close: "20:00" },
      sat: { open: "09:00", close: "14:30" },
    },
    load: 0.85,
    operator: null,
  },
  {
    key: "nerea",
    name: "Nerea Soler",
    kind: "PERSON",
    role: "Estilista",
    bio: "Especialista en cortes con movimiento, peinados y recogidos para bodas y comuniones. Hace la prueba de peinado unas semanas antes del evento.",
    photo: DEMO_PHOTOS.nerea,
    workingHours: {
      ...closedSunMon,
      tue: { open: "12:00", close: "20:00" },
      wed: { open: "12:00", close: "20:00" },
      thu: { open: "12:00", close: "20:00" },
      fri: { open: "11:00", close: "20:00" },
      sat: { open: "09:00", close: "14:30" },
    },
    load: 0.82,
    operator: { email: "nerea@estudio-olivo.example", displayName: "Nerea Soler", role: "TENANT_STAFF" },
  },
  {
    key: "irene",
    name: "Irene Martí",
    kind: "PERSON",
    role: "Esteticista",
    bio: "Manicura semipermanente, diseño de cejas y tratamientos faciales. Trabaja con cosmética vegana y explica en cada cita cómo mantener el resultado en casa.",
    photo: DEMO_PHOTOS.irene,
    workingHours: {
      ...closedSunMon,
      tue: { open: "09:30", close: "17:30" },
      wed: { open: "09:30", close: "17:30" },
      thu: { open: "11:30", close: "20:00" },
      fri: { open: "11:30", close: "20:00" },
      sat: { open: "09:00", close: "14:30" },
    },
    load: 0.85,
    operator: null,
  },
  {
    key: "cabina",
    name: "Cabina de tratamientos",
    kind: "SPACE",
    role: "Cabina privada",
    bio: "Sala independiente con camilla, luz regulable y lavacabezas reclinable para los tratamientos largos y los rituales capilares.",
    photo: DEMO_PHOTOS.cabina,
    workingHours: null,
    load: 0.42,
    operator: null,
  },
];

export const DEMO_SERVICES: DemoService[] = [
  {
    key: "corte-mujer",
    name: "Corte y peinado",
    durationMin: 45,
    price: 32,
    priceBeforeSeptember: 30,
    description: "Diagnóstico, lavado con masaje, corte adaptado a tu forma de cara y a cómo te peinas en casa, y peinado final.",
    shortText: "Lavado, corte a medida y peinado.",
    photo: null,
    staff: ["lucia", "nerea"],
    profile: "hair",
    weight: 14,
  },
  {
    key: "corte-hombre",
    name: "Corte masculino",
    durationMin: 30,
    price: 18,
    priceBeforeSeptember: null,
    description: "Corte a tijera o máquina, degradado si lo quieres, lavado y acabado con producto.",
    shortText: "Tijera o máquina, con lavado y acabado.",
    photo: DEMO_PHOTOS.serviceBarber,
    staff: ["marcos", "nerea"],
    profile: "groom",
    weight: 10,
  },
  {
    key: "barba",
    name: "Arreglo de barba",
    durationMin: 20,
    price: 12,
    priceBeforeSeptember: null,
    description: "Perfilado a navaja, toalla caliente y aceite hidratante.",
    shortText: "Navaja, toalla caliente y aceite.",
    photo: null,
    staff: ["marcos"],
    profile: "groom",
    weight: 4,
  },
  {
    key: "corte-infantil",
    name: "Corte infantil",
    durationMin: 30,
    price: 14,
    priceBeforeSeptember: null,
    description: "Para menores de 12 años. Sin prisas y con la familia al lado.",
    shortText: "Hasta 12 años.",
    photo: null,
    staff: ["marcos", "nerea"],
    profile: "groom",
    weight: 2,
    season: { 6: 1.4, 9: 1.8 },
  },
  {
    key: "peinado",
    name: "Lavado y peinado",
    durationMin: 30,
    price: 22,
    priceBeforeSeptember: null,
    description: "Lavado, secado con cepillo u ondas con plancha. Ideal antes de una cena o un evento.",
    shortText: "Secado con cepillo u ondas.",
    photo: null,
    staff: ["lucia", "nerea"],
    profile: "hair",
    weight: 4,
    season: { 5: 1.3, 6: 1.3, 12: 1.6 },
  },
  {
    key: "color-raiz",
    name: "Color de raíz",
    durationMin: 75,
    price: 45,
    priceBeforeSeptember: 42,
    description: "Retoque de raíz con tinte sin amoniaco, matizador y peinado. Guardamos la fórmula en tu ficha.",
    shortText: "Tinte sin amoniaco, matiz y peinado.",
    photo: DEMO_PHOTOS.serviceColor,
    staff: ["lucia", "nerea"],
    profile: "hair",
    weight: 6,
  },
  {
    key: "balayage",
    name: "Mechas balayage",
    durationMin: 150,
    price: 115,
    priceBeforeSeptember: null,
    description: "Aclarado a mano alzada para un rubio natural que crece sin marcar raíz. Incluye matiz, tratamiento y peinado.",
    shortText: "Rubio a mano alzada, con matiz y tratamiento.",
    photo: DEMO_PHOTOS.serviceBalayage,
    staff: ["lucia"],
    profile: "hair",
    weight: 3,
    season: { 4: 1.1, 5: 1.4, 6: 1.6, 7: 1.3, 9: 0.8 },
  },
  {
    key: "queratina",
    name: "Alisado de queratina",
    durationMin: 120,
    price: 95,
    priceBeforeSeptember: null,
    description: "Queratina sin formol que reduce el encrespado durante tres o cuatro meses. Te damos la pauta de lavado.",
    shortText: "Sin formol, de tres a cuatro meses.",
    photo: null,
    staff: ["lucia", "nerea"],
    profile: "hair",
    weight: 1.5,
    season: { 6: 1.5, 7: 1.4, 9: 1.6 },
  },
  {
    key: "recogido",
    name: "Recogido para eventos",
    durationMin: 60,
    price: 48,
    priceBeforeSeptember: null,
    description: "Recogido o semirrecogido para bodas, comuniones y celebraciones. Para novias, con prueba previa.",
    shortText: "Bodas, comuniones y celebraciones.",
    photo: null,
    staff: ["nerea", "lucia"],
    profile: "hair",
    weight: 1.2,
    season: { 4: 1.6, 5: 3.2, 6: 2.6, 7: 1.4, 9: 2.2, 10: 1.5 },
  },
  {
    key: "manicura",
    name: "Manicura semipermanente",
    durationMin: 45,
    price: 24,
    priceBeforeSeptember: null,
    description: "Limado, cutículas y esmaltado semipermanente que dura dos o tres semanas. Retirada incluida si es nuestra.",
    shortText: "Dura de dos a tres semanas.",
    photo: DEMO_PHOTOS.serviceNails,
    staff: ["irene"],
    profile: "beauty",
    weight: 8,
    season: { 6: 1.2, 7: 1.2, 12: 1.4 },
  },
  {
    key: "cejas",
    name: "Diseño de cejas",
    durationMin: 15,
    price: 14,
    priceBeforeSeptember: null,
    description: "Visagismo, depilación con hilo o pinza y tinte opcional.",
    shortText: "Visagismo e hilo o pinza.",
    photo: null,
    staff: ["irene"],
    profile: "beauty",
    weight: 5,
  },
  {
    key: "facial",
    name: "Higiene facial profunda",
    durationMin: 60,
    price: 45,
    priceBeforeSeptember: null,
    description: "Limpieza, exfoliación, extracción, mascarilla según tu piel y masaje final. En la cabina privada.",
    shortText: "Limpieza, extracción y mascarilla.",
    photo: DEMO_PHOTOS.serviceFacial,
    staff: ["cabina"],
    profile: "beauty",
    weight: 4,
    season: { 7: 0.7, 8: 0.6, 9: 1.3, 10: 1.3 },
  },
  {
    key: "ritual-capilar",
    name: "Ritual capilar con masaje",
    durationMin: 45,
    price: 35,
    priceBeforeSeptember: null,
    description: "Exfoliación del cuero cabelludo, mascarilla con vapor y masaje craneal en el lavacabezas reclinable.",
    shortText: "Exfoliación, vapor y masaje craneal.",
    photo: null,
    staff: ["cabina"],
    profile: "hair",
    weight: 2,
  },
];

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    key: "champu",
    name: "Champú reparador 250 ml",
    description: "Sin sulfatos. Para cabello teñido o con mechas; mantiene el color más tiempo.",
    price: 16.5,
    photo: DEMO_PHOTOS.productBottles,
    profiles: ["hair", "groom"],
    weight: 6,
  },
  {
    key: "mascarilla",
    name: "Mascarilla nutritiva 200 ml",
    description: "Uso semanal. Cinco minutos sobre medios y puntas antes de aclarar.",
    price: 21,
    photo: DEMO_PHOTOS.productBottles,
    profiles: ["hair"],
    weight: 4,
  },
  {
    key: "argan",
    name: "Aceite de argán 50 ml",
    description: "Dos gotas en las puntas con el pelo húmedo. Controla el encrespado sin apelmazar.",
    price: 24,
    photo: DEMO_PHOTOS.productSerum,
    profiles: ["hair"],
    weight: 3,
  },
  {
    key: "protector",
    name: "Protector térmico 150 ml",
    description: "Protege hasta 220 ºC al usar secador o plancha.",
    price: 15.9,
    photo: DEMO_PHOTOS.productBottles,
    profiles: ["hair"],
    weight: 3,
  },
  {
    key: "cera",
    name: "Cera mate 75 ml",
    description: "Fijación media y acabado sin brillo. Se retira con agua.",
    price: 13.5,
    photo: DEMO_PHOTOS.productSkincare,
    profiles: ["groom"],
    weight: 5,
  },
  {
    key: "aceite-barba",
    name: "Aceite de barba 30 ml",
    description: "Suaviza el vello y calma la piel después del afeitado.",
    price: 14,
    photo: DEMO_PHOTOS.productSerum,
    profiles: ["groom"],
    weight: 3,
  },
  {
    key: "serum",
    name: "Sérum de vitamina C 30 ml",
    description: "Antioxidante de uso diario por la mañana, antes de la crema solar.",
    price: 29,
    photo: DEMO_PHOTOS.productSerum,
    profiles: ["beauty"],
    weight: 4,
  },
  {
    key: "balsamo",
    name: "Bálsamo de manos y cutículas",
    description: "Con manteca de karité. Alarga la vida de la manicura.",
    price: 9.5,
    photo: DEMO_PHOTOS.productSkincare,
    profiles: ["beauty"],
    weight: 5,
  },
];

/** Invented first names and surnames: any match with a real person is a coincidence. */
export const FIRST_NAMES_HAIR = [
  "Marta", "Laura", "Carmen", "Ana", "Paula", "Elena", "Sara", "Cristina", "Lucía", "María", "Andrea", "Raquel",
  "Isabel", "Pilar", "Silvia", "Patricia", "Claudia", "Alba", "Noelia", "Rocío", "Beatriz", "Nuria", "Inés", "Julia",
  "Teresa", "Sonia", "Lorena", "Vicenta", "Amparo", "Rosa", "Eva", "Mireia", "Carla", "Irene", "Lidia", "Natalia",
];

export const FIRST_NAMES_GROOM = [
  "Javier", "Pablo", "Sergio", "Carlos", "David", "Álvaro", "Jorge", "Rubén", "Adrián", "Daniel", "Hugo", "Vicente",
  "Iván", "Raúl", "Marc", "Óscar", "Andrés", "Tomás", "Nacho", "Joan", "Pau", "Héctor",
];

export const SURNAMES = [
  "García", "Martínez", "López", "Sánchez", "Pérez", "Gómez", "Navarro", "Ruiz", "Moreno", "Muñoz", "Romero", "Alonso",
  "Torres", "Domínguez", "Gil", "Vázquez", "Serrano", "Ramos", "Blanco", "Molina", "Ortega", "Delgado", "Castro",
  "Ortiz", "Rubio", "Marín", "Sanz", "Iglesias", "Medina", "Garrido", "Cortés", "Santos", "Lozano", "Guerrero",
  "Cano", "Prieto", "Méndez", "Cruz", "Calvo", "Gallego", "Vidal", "León", "Herrera", "Peña", "Flores", "Cabrera",
  "Campos", "Vega", "Fuentes", "Carrasco", "Diez", "Reyes", "Caballero", "Aguilar", "Pascual", "Santana", "Herrero",
  "Montero", "Hidalgo", "Giménez", "Ferrando", "Llorens", "Climent", "Puig", "Sempere", "Benlloch",
];

export const DEMO_TAGS = [
  { key: "vip", name: "VIP", colorKey: "brand" },
  { key: "novia", name: "Novia 2026", colorKey: "info" },
  { key: "mananas", name: "Prefiere mañanas", colorKey: "neutral" },
  { key: "recomendada", name: "Viene recomendada", colorKey: "success" },
  { key: "hueco", name: "Avisar si hay hueco", colorKey: "warning" },
] as const;

export type DemoTagKey = (typeof DEMO_TAGS)[number]["key"];

/** Internal notes by profile. `{tone}` is filled with a colour formula. */
export const NOTE_TEMPLATES: Record<CustomerProfile, string[]> = {
  hair: [
    "Fórmula de raíz: {tone} + oxidante 20 vol, 35 min. Matiz con violeta 10 min.",
    "Le gusta el flequillo cortina, no más corto que las cejas. Secado con cepillo redondo.",
    "Pelo fino y con tendencia a encresparse. Recomendado protector térmico; lo usa a diario.",
    "Trae foto de referencia la próxima vez para subir el rubio de las puntas.",
    "Prefiere que la llamemos el día antes; no lee los correos.",
  ],
  groom: [
    "Degradado al 1 en laterales, arriba tijera dejando 4 cm. Raya al lado izquierdo.",
    "Barba: perfil bajo en mejillas, no tocar el bigote.",
    "Viene cada tres o cuatro semanas, casi siempre jueves por la tarde.",
    "Le encantó la cera mate; avisar cuando vuelva a haber stock.",
  ],
  beauty: [
    "Tono habitual de semipermanente: nude rosado. Forma almendra, largo corto.",
    "Piel mixta. En la higiene evitar exfoliante de grano; mejor enzimático.",
    "Cejas: respetar la cola, solo hilo en el entrecejo.",
    "Pregunta por el bono de faciales; explicar en la próxima visita.",
  ],
};

export const COLOR_TONES = ["7.1", "6.3", "8.13", "5.0", "9.1", "7.34", "6.0", "8.0"];

export const DEMO_LANDING_TEXT = {
  headline: "Tu pelo, sin prisas, en el corazón de Russafa",
  subheadline: "Peluquería, color y estética con cita previa. Un equipo pequeño que apunta tus fórmulas y se acuerda de cómo te gusta.",
  about:
    "Estudio Olivo nació en 2019 en un bajo de Russafa con dos sillones y muchas ganas. Hoy somos cuatro personas y una cabina de tratamientos, y seguimos trabajando igual: con cita, sin solapar clientas y con tiempo para hablar antes de cortar.\n\nTrabajamos con color sin amoniaco, cosmética vegana en estética y productos que nosotras mismas usamos. Apuntamos en tu ficha la fórmula de color, el largo y lo que no te gusta, para que no tengas que repetirlo cada vez.",
  seo: "Peluquería y estética en Russafa (València). Color sin amoniaco, balayage, barbería, manicura y faciales con cita previa online.",
  highlights: [
    { title: "Fórmulas apuntadas", text: "Guardamos tu tono y tu corte para que salga igual cada vez." },
    { title: "Color sin amoniaco", text: "Tintes respetuosos con el cuero cabelludo y matices a medida." },
    { title: "Cabina privada", text: "Faciales y rituales capilares en una sala aparte y silenciosa." },
    { title: "Cita en un minuto", text: "Elige servicio, persona y hora desde el móvil, sin llamar." },
  ],
  testimonials: [
    { quote: "Llevo tres años con Lucía y es la primera vez que el rubio me dura sin ponerse amarillo. Además se acuerda de todo.", author: "Marta G." },
    { quote: "Reservé el degradado desde el móvil a las once de la noche y al día siguiente estaba dentro en diez minutos.", author: "Pablo R." },
    { quote: "Nerea me hizo el recogido de la boda de mi hermana y aguantó hasta las cinco de la mañana.", author: "Claudia M." },
    { quote: "La higiene facial de Irene es la mejor que me han hecho en Valencia. Explica todo y no te vende nada que no necesites.", author: "Raquel S." },
  ],
  faq: [
    { question: "¿Puedo cambiar o cancelar mi cita?", answer: "Sí. En el correo de confirmación tienes un enlace para ver o cancelar la cita. Te pedimos que lo hagas con al menos 24 horas de antelación para poder ofrecer el hueco a otra persona." },
    { question: "¿Cuánto dura un balayage?", answer: "Unas dos horas y media, según el largo y el punto de partida. Si vienes de un color oscuro, primero haremos una valoración gratuita de 15 minutos." },
    { question: "¿Hacéis prueba de peinado para novias?", answer: "Sí, recomendamos hacerla entre tres y cuatro semanas antes. Reserva un recogido para eventos y escríbenos por WhatsApp para coordinar la fecha de la boda." },
    { question: "¿Cortáis a niños?", answer: "Sí, Marcos y Nerea cortan a menores de 12 años. Mejor a primera hora de la tarde, cuando el salón está más tranquilo." },
    { question: "¿Qué formas de pago aceptáis?", answer: "Tarjeta, Bizum y efectivo. El pago se hace en el salón al terminar." },
  ],
  pages: [
    {
      slug: "nuestro-color",
      title: "Nuestro color",
      inNav: true,
      body: "Antes de aplicar nada, miramos tu pelo con luz natural junto a la ventana y hablamos de lo que quieres conseguir y del mantenimiento que estás dispuesta a hacer.\n\nUsamos tintes sin amoniaco y oxidantes de baja concentración siempre que el resultado lo permite. Cada fórmula queda guardada en tu ficha con la fecha, el tiempo de exposición y el matiz, así que da igual quién te atienda: el tono sale igual.\n\nPara mechas y balayage trabajamos a mano alzada, sin papel de aluminio en la raíz, para que el crecimiento no marque una línea. Recomendamos un matiz cada seis u ocho semanas y una mascarilla semanal en casa.",
    },
    {
      slug: "cancelaciones",
      title: "Política de cancelación",
      inNav: false,
      body: "Puedes cancelar tu cita sin coste hasta 24 horas antes desde el enlace del correo de confirmación o escribiéndonos por WhatsApp.\n\nSi no puedes venir y no nos avisas, apuntamos la ausencia en tu ficha. A partir de la segunda ausencia sin aviso en un año, te pediremos que confirmes la cita por teléfono antes de reservar servicios de más de una hora.\n\nSi llegas con más de 15 minutos de retraso, intentaremos atenderte, pero puede que tengamos que acortar el servicio para no retrasar a la siguiente persona.",
    },
    {
      slug: "tarjeta-regalo",
      title: "Tarjeta regalo",
      inNav: false,
      body: "Regala cualquier servicio o un importe libre a partir de 20 euros. La tarjeta se compra en el salón, se entrega impresa en papel reciclado y es válida durante doce meses.\n\nQuien la recibe reserva su cita online de forma normal y la presenta al pagar.",
    },
  ],
  address: "Carrer de Russafa (número ficticio), 46006 València",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Russafa%2C+Val%C3%A8ncia",
  phone: "+34 960 000 000",
  whatsapp: "+34 600 000 000",
  email: "hola@estudio-olivo.example",
  social: [
    { network: "instagram", url: "https://www.instagram.com/estudio.olivo.demo" },
    { network: "tiktok", url: "https://www.tiktok.com/@estudio.olivo.demo" },
  ],
  announcement: "Nuevo: alisado de queratina sin formol. Pide cita para octubre.",
} as const;
