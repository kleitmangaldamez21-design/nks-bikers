// Guarda la invitación de la dirección (?salida=id o ?club=1) para abrirla después de iniciar sesión.
import { isUuid } from './invite';

const KEY = 'pending-event';

const url = new URL(window.location.href);
const invited = url.searchParams.get('salida');
if (invited !== null) {
  url.searchParams.delete('salida');
  window.history.replaceState(null, '', url.href);
  if (isUuid(invited)) {
    try { window.localStorage.setItem(KEY, invited); } catch { /* navegación privada */ }
  }
}

const CLUB = 'pending-club';

const toClub = url.searchParams.has('club');
if (toClub) {
  url.searchParams.delete('club');
  window.history.replaceState(null, '', url.href);
  try { window.localStorage.setItem(CLUB, '1'); } catch { /* navegación privada */ }
}

export function takePendingClub(): boolean {
  try {
    const pending = window.localStorage.getItem(CLUB) === '1';
    window.localStorage.removeItem(CLUB);
    return pending;
  } catch {
    return toClub;
  }
}

export function takePendingEvent(): string | null {
  try {
    const id = window.localStorage.getItem(KEY);
    window.localStorage.removeItem(KEY);
    return id;
  } catch {
    return invited && isUuid(invited) ? invited : null;
  }
}
