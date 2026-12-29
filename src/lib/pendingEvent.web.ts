// Guarda la invitación de la dirección (?salida=id) para abrirla después de iniciar sesión.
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

export function takePendingEvent(): string | null {
  try {
    const id = window.localStorage.getItem(KEY);
    window.localStorage.removeItem(KEY);
    return id;
  } catch {
    return invited && isUuid(invited) ? invited : null;
  }
}
