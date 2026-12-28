export type ChecklistItem = { id: string; label: string; done: boolean };
export type Checklist = { items: ChecklistItem[]; updatedAt: string; dirty: boolean };

const DEFAULTS = [
  'Casco y correa ajustada', 'Guantes, chaqueta y botas', 'Licencia y tarjeta de circulación',
  'Presión y estado de llantas', 'Frenos delantero y trasero', 'Luces y direccionales',
  'Nivel de aceite', 'Cadena o transmisión', 'Combustible suficiente', 'Celular cargado',
];

export const defaultChecklist = (): Checklist => ({
  items: DEFAULTS.map((label, i) => ({ id: `d${i}`, label, done: false })),
  updatedAt: new Date(0).toISOString(),
  dirty: false,
});

/** Gana la versión más reciente; una copia local sin sincronizar no se pierde si es más nueva. */
export function mergeChecklist(local: Checklist | null, remote: Checklist | null): Checklist {
  if (!local) return remote ?? defaultChecklist();
  if (!remote) return { ...local, dirty: true };
  if (local.dirty && Date.parse(local.updatedAt) >= Date.parse(remote.updatedAt)) return local;
  return remote;
}
