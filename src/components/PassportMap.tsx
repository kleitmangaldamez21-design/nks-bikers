import type { Country } from '../lib/passport';

/** El mapa del pasaporte solo está disponible en la web; en el teléfono queda la lista. */
export default function PassportMap(_: { country: Country; visited: Set<number> }) {
  return null;
}
