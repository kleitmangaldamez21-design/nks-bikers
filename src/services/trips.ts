// Viajes, etapas, gastos, comprobantes y pagos.
import { uuid } from '../lib/id';
import { Category, Expense, Member, Payment } from '../lib/money';
import { supabase } from '../lib/supabase';

export type Trip = {
  id: string; name: string; starts_on: string; ends_on: string; budget: number;
  distance_km: number; is_owner: boolean; spent: number;
};
export type Stage = { id: string; day: string; title: string; lodging: string; notes: string };
export type TripDetail = Omit<Trip, 'spent'> & {
  event_id: string | null; members: Member[]; expenses: Expense[]; stages: Stage[]; payments: Payment[];
};
export type MyExpense = {
  id: string; trip_id: string | null; trip_name: string | null; category: Category; amount: number;
  spent_on: string; note: string; liters: number | null; receipt_path: string | null;
};

async function call<T>(name: string, args?: object): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    throw new Error(error.code === 'PGRST202' ? 'Falta ejecutar el script 0012 en Supabase.'
      : 'No se pudo completar. Revisa tu conexión y los datos.');
  }
  return data as T;
}

export const myTrips = () => call<Trip[]>('my_trips');
export const myExpenses = () => call<MyExpense[]>('my_expenses');
export const tripDetail = (trip: string) => call<TripDetail | null>('trip_detail', { trip });

export const saveTrip = (t: {
  trip: string | null; name: string; starts_on: string; ends_on: string; budget: number; distance_km: number; event: string | null;
}) => call<string>('save_trip', t);
export const deleteTrip = (trip: string) => call('delete_trip', { trip });

export const addStage = (trip: string, s: Omit<Stage, 'id'>) => call('add_stage', { trip, ...s });
export const deleteStage = (stage: string) => call('delete_stage', { stage });

export const addPayment = (trip: string, from_user: string, to_user: string, amount: number) =>
  call('add_payment', { trip, from_user, to_user, amount });
export const deletePayment = (payment: string) => call('delete_payment', { payment });

const receipts = () => supabase.storage.from('receipts');

export async function addExpense(userId: string, e: {
  trip: string | null; category: Category; amount: number; spent_on: string; note: string;
  liters: number | null; shared: boolean;
}, photo: Blob | null) {
  let receipt_path: string | null = null;
  if (photo) {
    receipt_path = `${userId}/${uuid()}.jpg`;
    const { error } = await receipts().upload(receipt_path, photo, { contentType: 'image/jpeg' });
    if (error) throw new Error('No se pudo subir el comprobante.');
  }
  try { await call('add_expense', { ...e, receipt_path }); } catch (error) {
    if (receipt_path) await receipts().remove([receipt_path]);
    throw error;
  }
}

export async function deleteExpense(expense: string) {
  const path = await call<string | null>('delete_expense', { expense });
  if (path) await receipts().remove([path]);
}

export async function receiptUrl(path: string): Promise<string> {
  const { data, error } = await receipts().createSignedUrl(path, 600);
  if (error) throw new Error('No se pudo abrir el comprobante.');
  return data.signedUrl;
}

/** Antes de eliminar la cuenta. Si el script aún no se ejecutó, no hay nada que borrar. */
export async function removeOwnReceipts() {
  const { data, error } = await supabase.rpc('my_receipt_paths');
  if (!error && data?.length) {
    const { error: failed } = await receipts().remove(data as string[]);
    if (failed) throw new Error('No se pudieron borrar tus comprobantes.');
  }
}
