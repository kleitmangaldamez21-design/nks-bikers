// Enlace temporal para la familia y contactos de emergencia: reglas sin efectos.
export type Contact = { name: string; phone: string };
export const MAX_CONTACTS = 5;

/** El código va en el fragmento (#): el navegador no lo envía al servidor de la web. */
export const familyUrl = (base: string, token: string) => `${base.split(/[?#]/)[0]}#seguir=${token}`;
export const tokenFromHash = (hash: string) => /^#seguir=([0-9a-f]{64})$/.exec(hash)?.[1] ?? null;

/** null si el número no tiene entre 8 y 15 dígitos (con código de país). */
export function phoneDigits(phone: string): string | null {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 8 && digits.length <= 15 ? digits : null;
}

/** Añade o actualiza por número, sin pasar del máximo. */
export function withContact(list: Contact[], name: string, phone: string): Contact[] {
  const digits = phoneDigits(phone);
  if (!digits) throw new Error('Escribe el número completo, con código de país.');
  const rest = list.filter((c) => c.phone !== digits);
  if (rest.length >= MAX_CONTACTS) throw new Error(`Puedes guardar hasta ${MAX_CONTACTS} contactos.`);
  return [...rest, { name: name.trim().slice(0, 40), phone: digits }];
}

export const contactLabel = (c: Contact) => c.name || `+${c.phone}`;

export const INCIDENTS = { caida: 'Caída', choque: 'Choque', falla: 'Falla mecánica', otro: 'Otro' } as const;
export type IncidentKind = keyof typeof INCIDENTS;
