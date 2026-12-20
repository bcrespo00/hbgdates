export const states = {
  DRAFT: "Borrador", PENDING: "Pendiente", CHANGES_REQUIRED: "Cambios requeridos",
  CONFIRMED: "Confirmada", CANCELLED: "Cancelada", COMPLETED: "Completada",
};
export const groupStates = { ...states, PARTIAL_CANCELLED: "Cancelada parcialmente",
  PARTIAL_CONFIRMED: "Confirmada parcialmente", MIXED: "Estados distintos" };
export type Status = keyof typeof states;
export type Discount = { discount_type: "FIXED" | "PERCENT"; discount_value: number };
export type Slot = Discount & {
  id?: number; appointment_date: string; estimated_duration: number | null;
  price: number | null; service: number; service_name: string; suggested_deposit: number;
  status: Status; other_details: string; related_appointment: number | null;
};
export type Guest = {
  customer: number; customer_name: string; travel_cost: number | null; appointments: Slot[];
};
export type PaymentSummary = {
  state: "UNPAID" | "DEPOSIT_DUE" | "PARTIAL" | "PAID" | "CREDIT" | "PROVISIONAL" | "RETAINED" | "CANCELLED";
  retained: number;
  paid: number; due: number; credit: number; deposit_due: number;
};
export type Reservation = Discount & {
  id?: number; version?: number; customer: number; customer_name: string;
  place: number | null; place_name: string; deposit_amount: number; deposit_manual: boolean;
  status?: keyof typeof groupStates; other_details: string; participants: Guest[];
  total?: number; pending?: boolean; payments?: PaymentSummary;
};
export const euro = (value: number | null) => value === null ? "Por valorar" :
  value.toLocaleString("es-ES", {style: "currency", currency: "EUR"});
export function local(iso: string) {
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function groupTime(row: Reservation, day: string) {
  const slots = row.participants.flatMap(g => g.appointments)
    .filter(s => s.status !== "CANCELLED" && local(s.appointment_date).startsWith(day));
  if (!slots.length) return "Sin citas activas";
  const first = Math.min(...slots.map(s => Date.parse(s.appointment_date)));
  const start = local(new Date(first).toISOString()).slice(11);
  if (slots.some(s => !s.estimated_duration)) return start + " · Fin pendiente";
  const last = Math.max(...slots.map(s => Date.parse(s.appointment_date) + (s.estimated_duration ?? 0) * 60000));
  const end = local(new Date(last).toISOString());
  return start + " – " + (end.startsWith(day) ? end.slice(11) : end.replace("T", " ")) + " (fin estimado)";
}

export function time(slot: Slot) {
  const start = local(slot.appointment_date);
  if (!slot.estimated_duration) return start.slice(11) + " · Fin pendiente";
  const end = local(new Date(Date.parse(slot.appointment_date) + slot.estimated_duration * 60000).toISOString());
  return start.slice(11) + " – " + (end.slice(0, 10) === start.slice(0, 10) ? end.slice(11) : end.replace("T", " "));
}
const blank = { discount_type: "FIXED", discount_value: 0 } as const;
export const calendarMax = String(new Date().getFullYear() + 100);
export function nextSlot(previous: Slot): Slot {
  const start = Date.parse(previous.appointment_date) + (previous.estimated_duration || 15) * 60000;
  return { ...newSlot(), appointment_date: new Date(start).toISOString() };
}
export function newSlot(): Slot {
  return { ...blank, appointment_date: new Date(Math.ceil(Date.now() / 900000) * 900000).toISOString(),
    service: 0, service_name: "", estimated_duration: null, price: null, suggested_deposit: 0,
    status: "DRAFT", related_appointment: null, other_details: "" };
}
export function newGuest(): Guest {
  return { customer: 0, customer_name: "", travel_cost: null, appointments: [newSlot()] };
}
export function newBooking(): Reservation {
  return { ...blank, customer: 0, customer_name: "", place: null, place_name: "",
    deposit_amount: 0, deposit_manual: false, other_details: "", participants: [newGuest()] };
}
export function canChange(current: Status, target: Status) {
  if (current === "COMPLETED" || current === target) return false;
  if (current === "CANCELLED") return target === "PENDING";
  return target !== "PENDING";
}
export function groupChange(row: Reservation, status: Status): Reservation {
  return { ...row, participants: row.participants.map(g => ({ ...g,
    appointments: g.appointments.map(s => canChange(s.status, status) ? { ...s, status } : s) })) };
}
const cents = (n: number) => Math.round(n * 100);
function net(base: number, discount: Discount) {
  const value = cents(discount.discount_value);
  return Math.max(0, base - (discount.discount_type === "PERCENT" ? Math.round(base * value / 10000) : value));
}
export function totals(row: Reservation) {
  let services = 0, travel = 0, deposit = 0, pending = false;
  for (const guest of row.participants) {
    const active = guest.appointments.filter(s => s.status !== "CANCELLED");
    if (!active.length) continue;
    pending ||= guest.travel_cost === null;
    travel += cents(guest.travel_cost ?? 0);
    for (const s of active) {
      pending ||= s.price === null;
      services += net(cents(s.price ?? 0), s);
      deposit += cents(s.suggested_deposit);
    }
  }
  return { total: (net(services, row) + travel) / 100, pending,
    deposit: row.deposit_manual ? row.deposit_amount : deposit / 100 };
}
