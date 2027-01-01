// Gastos, presupuesto, reparto entre participantes y estimación de combustible.
export const CATEGORIES = {
  fuel: 'Combustible', food: 'Alimentación', lodging: 'Hospedaje', toll: 'Peajes', other: 'Otros',
} as const;
export type Category = keyof typeof CATEGORIES;

export type Expense = {
  id: string; user_id: string; category: Category; amount: number; spent_on: string;
  note: string; liters: number | null; shared: boolean; receipt_path: string | null;
};
export type Member = { id: string; name: string };
export type Payment = { id: string; from_user: string; to_user: string; amount: number };

export const money = (n: number) => `$${n.toFixed(2)}`;

/** "12", "12.5" o "12,50"; null si no es un monto. */
export function parseAmount(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(clean)) return null;
  const n = Number(clean);
  return n > 0 && n <= 1_000_000 ? n : null;
}

const cents = (n: number) => Math.round(n * 100);

export function byCategory(expenses: { category: Category; amount: number }[]) {
  const sums = new Map<Category, number>();
  for (const e of expenses) sums.set(e.category, (sums.get(e.category) ?? 0) + cents(e.amount));
  return (Object.keys(CATEGORIES) as Category[]).filter((c) => sums.has(c)).map((c) => ({ category: c, amount: sums.get(c)! / 100 }));
}

export const total = (expenses: { amount: number }[]) => expenses.reduce((s, e) => s + cents(e.amount), 0) / 100;

/** Aviso al llegar al 80 % y al 100 % del presupuesto. Sin presupuesto no avisa. */
export function budgetStatus(spent: number, budget: number): { level: 'ok' | 'warn' | 'over'; part: number } {
  if (budget <= 0) return { level: 'ok', part: 0 };
  const part = spent / budget;
  return { level: part >= 1 ? 'over' : part >= 0.8 ? 'warn' : 'ok', part };
}

/**
 * Saldo de cada participante: positivo si le deben, negativo si debe.
 * Los gastos compartidos se dividen en partes iguales y los centavos sobrantes se reparten de uno en uno.
 */
export function balances(members: Member[], expenses: Expense[], payments: Payment[]) {
  const net = new Map(members.map((m) => [m.id, 0]));
  const ids = [...net.keys()].sort();
  const add = (id: string, value: number) => { if (net.has(id)) net.set(id, net.get(id)! + value); };
  let turn = 0;
  for (const e of expenses) {
    if (!e.shared || !net.has(e.user_id)) continue; // quien ya no participa queda fuera de la cuenta
    const value = cents(e.amount);
    add(e.user_id, value);
    const share = Math.floor(value / ids.length);
    let rest = value - share * ids.length;
    ids.forEach((id) => add(id, -share));
    for (; rest > 0; rest--) add(ids[turn++ % ids.length], -1);
  }
  for (const p of payments) {
    if (!net.has(p.from_user) || !net.has(p.to_user)) continue;
    add(p.from_user, cents(p.amount));
    add(p.to_user, -cents(p.amount));
  }
  return members.map((m) => ({ ...m, balance: net.get(m.id)! / 100 }));
}

/** Quién le paga a quién para quedar a mano, con el menor número de pagos razonable. */
export function settlements(list: { id: string; name: string; balance: number }[]) {
  const owe = list.filter((x) => x.balance < 0).map((x) => ({ ...x, left: -cents(x.balance) })).sort((a, b) => b.left - a.left);
  const due = list.filter((x) => x.balance > 0).map((x) => ({ ...x, left: cents(x.balance) })).sort((a, b) => b.left - a.left);
  const out: { from: Member; to: Member; amount: number }[] = [];
  for (let i = 0, j = 0; i < owe.length && j < due.length;) {
    const value = Math.min(owe[i].left, due[j].left);
    out.push({ from: { id: owe[i].id, name: owe[i].name }, to: { id: due[j].id, name: due[j].name }, amount: value / 100 });
    owe[i].left -= value; due[j].left -= value;
    if (!owe[i].left) i++;
    if (!due[j].left) j++;
  }
  return out;
}

/** Litros y costo aproximado de recorrer `km`. */
export function fuelEstimate(km: number, kmPerL: number, pricePerL: number) {
  const liters = km / kmPerL;
  return { liters, cost: liters * pricePerL };
}

/**
 * Rendimiento real entre cargas: kilómetros recorridos divididos entre los litros anotados.
 * Solo es una referencia: depende de que se anoten todas las cargas y se graben los recorridos.
 */
export function realKmPerL(km: number, fuel: { liters: number | null }[]): number | null {
  const liters = fuel.reduce((s, f) => s + (f.liters ?? 0), 0);
  const value = liters > 0 ? km / liters : 0;
  return value > 0 && value <= 150 ? value : null;
}
