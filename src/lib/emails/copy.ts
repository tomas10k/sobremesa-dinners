import type { Lang } from "@/lib/i18n";
import type { EmailKind } from "./schedule";

/**
 * Default wording. The subject and the opening paragraph (and, in the thank-yous,
 * a recap of the night) can be edited per dinner in the admin; {name}, {number},
 * {topic} and {seats} are filled in per recipient. Subjects are in English for
 * everyone; the body is in each guest's language.
 */
type Copy = { subject: string; eyebrow: string; heading: string; intro: string };

const es: Record<EmailKind, Copy> = {
  speaker_hold: {
    subject: "Save the date: Sobremesa No. {number}",
    eyebrow: "Guarda la fecha",
    heading: "Gracias, {name}.",
    intro: "Gracias por sumarte como speaker a Sobremesa No. {number}: {topic}. Con esta invitación apartas la fecha en tu calendario. Un día antes te mandamos la dirección, quién más va a estar en la mesa y qué quieren escuchar los estudiantes.",
  },
  speaker_day: {
    subject: "Tomorrow: the table is set, Sobremesa No. {number}",
    eyebrow: "Mañana",
    heading: "La mesa está puesta, {name}.",
    intro: "Nos vemos mañana. Aquí está la dirección, las preguntas que guiarán la conversación, quién más va a estar en la mesa y qué les interesa escuchar a los estudiantes.",
  },
  speaker_after: {
    subject: "Thank you for Sobremesa No. {number}",
    eyebrow: "Gracias",
    heading: "Gracias, {name}.",
    intro: "Gracias por ser parte de Sobremesa No. {number}. Fue una noche especial y nos llevamos aprendizajes para cada mesa que viene.",
  },
  student_week: {
    subject: "You're in: Sobremesa No. {number}",
    eyebrow: "Tu aplicación fue aceptada",
    heading: "Tienes lugar, {name}.",
    intro: "Gracias por aplicar. Leímos lo que compartiste y te apartamos un lugar en la mesa. Solo hay {seats} lugares y uno es tuyo, así que esperamos que lo aproveches al máximo.",
  },
  student_waitlist: {
    subject: "You're on the waitlist: Sobremesa No. {number}",
    eyebrow: "Lista de espera",
    heading: "Gracias por aplicar, {name}.",
    intro: "Recibimos muchas más aplicaciones que lugares para Sobremesa No. {number}: {topic}. Por ahora la mesa está llena, pero estás en la lista de espera: si se abre un lugar, te escribimos de inmediato.\n\nSi ya no puedes ir, responde a este correo y le damos el lugar a alguien más.",
  },
  student_no: {
    subject: "About your application: Sobremesa No. {number}",
    eyebrow: "Tu aplicación",
    heading: "Gracias por aplicar, {name}.",
    intro: "Recibimos muchas más aplicaciones que lugares, y esta vez no pudimos darte uno en Sobremesa No. {number}. Leímos lo que compartiste y nos encantaría verte en una próxima mesa: aplica a la siguiente cuando la abramos.",
  },
  student_day: {
    subject: "Tomorrow: Sobremesa No. {number}",
    eyebrow: "Mañana",
    heading: "Nos vemos mañana, {name}.",
    intro: "Te dejamos la dirección. Si al final no puedes venir, avísanos hoy para darle tu lugar a alguien de la lista de espera.",
  },
  student_after: {
    subject: "Thank you for coming to Sobremesa No. {number}",
    eyebrow: "Gracias",
    heading: "Gracias, {name}.",
    intro: "Gracias por sentarte con nosotros en Sobremesa No. {number}. Ojalá te hayas llevado una conversación y una relación nuevas.",
  },
};

const en: Record<EmailKind, Copy> = {
  speaker_hold: {
    subject: "Save the date: Sobremesa No. {number}",
    eyebrow: "Save the date",
    heading: "Thank you, {name}.",
    intro: "Thank you for joining Sobremesa No. {number} as a speaker: {topic}. This invitation holds the date on your calendar. The day before, we'll send you the address, who else will be at the table and what the students want to hear.",
  },
  speaker_day: {
    subject: "Tomorrow: the table is set, Sobremesa No. {number}",
    eyebrow: "Tomorrow",
    heading: "The table is set, {name}.",
    intro: "See you tomorrow. Here is the address, the questions that will guide the conversation, who else will be at the table and what the students are curious about.",
  },
  speaker_after: {
    subject: "Thank you for Sobremesa No. {number}",
    eyebrow: "Thank you",
    heading: "Thank you, {name}.",
    intro: "Thank you for being part of Sobremesa No. {number}. It was a special night, and we took away lessons we will carry into every table after this one.",
  },
  student_week: {
    subject: "You're in: Sobremesa No. {number}",
    eyebrow: "Your application was accepted",
    heading: "You're in, {name}.",
    intro: "Thank you for applying. We read what you shared and saved you a seat at the table. There are only {seats} seats and one is yours, so we hope you make the most of it.",
  },
  student_waitlist: {
    subject: "You're on the waitlist: Sobremesa No. {number}",
    eyebrow: "Waitlist",
    heading: "Thank you for applying, {name}.",
    intro: "We received many more applications than seats for Sobremesa No. {number}: {topic}. The table is full for now, but you're on the waitlist: if a seat opens up, we'll write to you right away.\n\nIf you can no longer make it, just reply to this email and we'll offer the seat to someone else.",
  },
  student_no: {
    subject: "About your application: Sobremesa No. {number}",
    eyebrow: "Your application",
    heading: "Thank you for applying, {name}.",
    intro: "We received many more applications than seats, and this time we couldn't offer you one at Sobremesa No. {number}. We read what you shared and would love to see you at a future table: apply to the next one when it opens.",
  },
  student_day: {
    subject: "Tomorrow: Sobremesa No. {number}",
    eyebrow: "Tomorrow",
    heading: "See you tomorrow, {name}.",
    intro: "Here's the address. If you can no longer make it, let us know today so we can offer your seat to someone on the waitlist.",
  },
  student_after: {
    subject: "Thank you for coming to Sobremesa No. {number}",
    eyebrow: "Thank you",
    heading: "Thank you, {name}.",
    intro: "Thank you for joining us at Sobremesa No. {number}. We hope you left with a new conversation and a new connection.",
  },
};

export const EMAIL_COPY: Record<Lang, Record<EmailKind, Copy>> = { es, en };

/** Labels shared by every email. */
export const EMAIL_LABELS = {
  es: {
    when: "Cuándo", where: "Dónde", topic: "Tema",
    whereLater: "Te mandamos la dirección un día antes.",
    whosComing: "Quién va a estar", whatsNext: "Qué sigue",
    nextAddress: (day: string) => `El ${day} te mandamos la dirección.`,
    nextInvite: "Al confirmar te llega la invitación para tu calendario, desde hola@sobremesadinners.com. Si algo cambia, puedes cancelar desde ahí.",
    hear: "Lo que los estudiantes quieren escuchar",
    fellow: "Los otros speakers",
    students: (n: number) => `Los ${n} estudiantes`, profile: "Perfil", viewProfile: "Ver perfil",
    year: (y: string) => (y === "1" ? "MBA de primer año" : "MBA de segundo año"),
    pay: "Aparta tu lugar", payLead: "Para apartarlo, cubre tu parte de la cena:", via: "por",
    payButton: "Pagar por Venmo", zelleName: (n: string) => `A nombre de ${n}`, payNote: (note: string) => `Pon “${note}” en la nota.`,
    unpaid: "Todavía no vemos tu pago", confirm: "Confirmar mi lugar",
    confirmNote: "Con un clic confirmas tu lugar y agregas la cena a tu calendario. Ahí también puedes contarnos si tienes alguna restricción alimentaria.",
    photos: "La noche", seeMore: "Ver todas las fotos", recap: "Lo que nos llevamos",
    seeDinner: "Ver la cena", seeOnMaps: "Ver la ubicación en Google Maps",
    guiding: "Preguntas guía", votes: (n: number) => (n === 1 ? "1 estudiante la eligió" : `${n} estudiantes la eligieron`),
    seeStudents: (n: number) => `Ver a los ${n} estudiantes`,
    seeStudentsNote: "Quiénes son, qué estudian y qué les gustaría preguntarte.",
    keepInTouch: "Sigue en contacto con los speakers",
    keepInTouchIntro: "Estos speakers nos dijeron que con gusto siguen la conversación:",
    holdNote: "La invitación ya viene en este correo: acéptala para guardar la fecha en tu calendario.",
    contact: "¿Algo cambió?",
    contactIntro: "Si necesitas mover algo o ya no puedes venir, escríbenos directo por WhatsApp.",
    contactButton: (name: string) => `WhatsApp con ${name}`,
    feedback: "Dos minutos de feedback",
    feedbackIntro: "Si tienes un minuto, nos encantaría saber cómo te fue. Nos ayuda a darle forma a las próximas cenas.",
    feedbackButton: "Compartir feedback",
    whatsapp: "Sigamos en contacto",
    whatsappIntro: "Armamos una comunidad de WhatsApp para los que han estado en la mesa: speakers y estudiantes.",
    whatsappButton: "Unirme al WhatsApp",
    questions: "Si tienes cualquier pregunta, responde a este correo.",
    signBefore: "Nos vemos en la mesa,", signAfter: "Con gratitud,", signers: "Daniela y Tomás",
    whyStudent: (n: number) => `Recibiste este correo porque aplicaste a Sobremesa No. ${n}.`,
    whySpeaker: (n: number) => `Recibiste este correo porque eres speaker de Sobremesa No. ${n}.`,
  },
  en: {
    when: "When", where: "Where", topic: "Topic",
    whereLater: "We'll send you the address the day before.",
    whosComing: "Who's coming", whatsNext: "What's next",
    nextAddress: (day: string) => `On ${day} we'll send the address.`,
    nextInvite: "Once you confirm, the calendar invitation arrives from hola@sobremesadinners.com. If something changes, you can cancel from there.",
    hear: "What the students want to hear",
    fellow: "Your fellow speakers",
    students: (n: number) => `The ${n} students`, profile: "Profile", viewProfile: "View profile",
    year: (y: string) => (y === "1" ? "1st-year MBA" : "2nd-year MBA"),
    pay: "Hold your seat", payLead: "To lock it in, cover your share of the dinner:", via: "via",
    payButton: "Pay with Venmo", zelleName: (n: string) => `Account name: ${n}`, payNote: (note: string) => `Add “${note}” in the note.`,
    unpaid: "We haven't seen your payment yet", confirm: "Confirm my seat",
    confirmNote: "One tap confirms your seat and adds the dinner to your calendar. You can also tell us about any dietary restrictions there.",
    photos: "The night", seeMore: "See all the photos", recap: "What we took away",
    seeDinner: "See the dinner", seeOnMaps: "See the location on Google Maps",
    guiding: "Guiding questions", votes: (n: number) => (n === 1 ? "1 student picked it" : `${n} students picked it`),
    seeStudents: (n: number) => `See the ${n} students`,
    seeStudentsNote: "Who they are, what they study and what they'd like to ask you.",
    keepInTouch: "Stay in touch with the speakers",
    keepInTouchIntro: "These speakers told us they're happy to keep the conversation going:",
    holdNote: "The invitation is attached to this email: accept it to hold the date on your calendar.",
    contact: "Something came up?",
    contactIntro: "If you need to move something or can no longer make it, message us directly on WhatsApp.",
    contactButton: (name: string) => `WhatsApp ${name}`,
    feedback: "Two minutes of feedback",
    feedbackIntro: "If you have a minute, we would love to hear how it went for you. It helps us shape the next dinners.",
    feedbackButton: "Share your feedback",
    whatsapp: "Let's keep in touch",
    whatsappIntro: "We started a WhatsApp community for everyone who has been at the table: speakers and students.",
    whatsappButton: "Join the WhatsApp",
    questions: "If you have any questions, just reply to this email.",
    signBefore: "See you at the table,", signAfter: "With gratitude,", signers: "Daniela and Tomás",
    whyStudent: (n: number) => `You received this because you applied to Sobremesa No. ${n}.`,
    whySpeaker: (n: number) => `You received this because you're a speaker at Sobremesa No. ${n}.`,
  },
} as const;

/** Short emails sent on their own (not from the composer). Subjects in English, like the rest. */
const notice = (subject: string, eyebrow: string, heading: string, intro: string) => ({ subject, eyebrow, heading, intro });
export const NOTICE_COPY = {
  es: {
    seat_confirmed: notice(
      "Your seat is confirmed: Sobremesa No. {number}",
      "Lugar confirmado", "Nos vemos en la mesa, {name}.",
      "Aquí va la invitación para tu calendario: acéptala para guardar la fecha. Un día antes te mandamos la dirección.\n\nSi algo cambia, puedes cancelar tu lugar desde la invitación o escribirnos por WhatsApp.",
    ),
    seat_cancelled: notice(
      "Seat cancelled: Sobremesa No. {number}",
      "Lugar cancelado", "Gracias por avisarnos, {name}.",
      "Cancelamos tu lugar en Sobremesa No. {number} y lo quitamos de tu calendario. Ojalá nos veamos en una próxima mesa.",
    ),
  },
  en: {
    seat_confirmed: notice(
      "Your seat is confirmed: Sobremesa No. {number}",
      "Seat confirmed", "See you at the table, {name}.",
      "Here is the invitation for your calendar: accept it to hold the date. The day before, we'll send you the address.\n\nIf something changes, you can cancel your seat from the invitation or message us on WhatsApp.",
    ),
    seat_cancelled: notice(
      "Seat cancelled: Sobremesa No. {number}",
      "Seat cancelled", "Thanks for letting us know, {name}.",
      "We cancelled your seat at Sobremesa No. {number} and took it off your calendar. We hope to see you at a future table.",
    ),
  },
} as const;
