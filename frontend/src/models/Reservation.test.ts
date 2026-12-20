import { expect, test } from "vitest";
import { groupTime, groupChange, newBooking, newGuest, newSlot, time, totals } from "./Reservation";

test("aplica descuentos en orden y cobra un único desplazamiento por persona", () => {
  const row = newBooking();
  const slot = {...newSlot(), price:100, discount_value:10, suggested_deposit:20};
  row.discount_type = "PERCENT";
  row.discount_value = 10;
  row.participants = [
    {...newGuest(), travel_cost:10, appointments:[slot,slot]},
    {...newGuest(), travel_cost:0, appointments:[slot]},
  ];
  expect(totals(row)).toEqual({ total:253, pending:false, deposit:60 });
  expect(totals(groupChange(row,"CANCELLED"))).toEqual({ total:0, pending:false, deposit:0 });
  row.participants[0].travel_cost = null;
  expect(totals(row).pending).toBe(true);
});

test("muestra la fecha final si el servicio termina al día siguiente", () => {
  const slot = {...newSlot(), appointment_date:new Date(2027,0,3,23,45).toISOString(), estimated_duration:30};
  expect(time(slot)).toBe("23:45 – 2027-01-04 00:15");
});

test("las acciones de grupo respetan citas completadas y cancelaciones individuales", () => {
  const row = newBooking();
  row.participants[0].appointments = [
    { ...newSlot(), status:"CANCELLED" }, { ...newSlot(), status:"COMPLETED" }, newSlot(),
  ];
  const confirmed = groupChange(row, "CONFIRMED");
  expect(confirmed.participants[0].appointments.map(s => s.status)).toEqual(["CANCELLED","COMPLETED","CONFIRMED"]);
  const restored = groupChange(confirmed, "PENDING");
  expect(restored.participants[0].appointments.map(s => s.status)).toEqual(["PENDING","COMPLETED","CONFIRMED"]);
});

test("el horario grupal usa el fin más tardío y omite cancelaciones", () => {
  const row = newBooking();
  const slot = (hour: number, duration: number | null) => ({
    ...newSlot(), appointment_date:new Date(2027,0,3,hour).toISOString(), estimated_duration:duration,
  });
  const slots = [slot(10,30), slot(9,180), {...slot(8,null), status:"CANCELLED" as const}];
  row.participants[0].appointments = slots;
  expect(groupTime(row,"2027-01-03")).toBe("09:00 – 12:00 (fin estimado)");
  slots.push(slot(15,null));
  expect(groupTime(row,"2027-01-03")).toBe("09:00 · Fin pendiente");
});
