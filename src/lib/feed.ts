export const REACTIONS = [
  ['love', '❤️', 'Me encanta'],
  ['like', '👍', 'Me gusta'],
  ['fun', '😂', 'Fue divertido'],
  ['again', '🔁', 'Que se repita'],
] as const;
export type Reaction = (typeof REACTIONS)[number][0];
export type Counts = Partial<Record<Reaction, number>>;

/** Cómo quedan los conteos al cambiar mi reacción, para mostrarlo sin esperar al servidor. */
export function applyReaction(counts: Counts, mine: Reaction | null, next: Reaction | null): Counts {
  const out = { ...counts };
  if (mine) out[mine] = Math.max(0, (out[mine] ?? 0) - 1);
  if (next) out[next] = (out[next] ?? 0) + 1;
  return out;
}
