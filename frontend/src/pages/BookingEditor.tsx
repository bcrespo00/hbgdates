import { IonAccordion, IonAccordionGroup, IonRow, IonCol, IonLabel, IonButton, IonCheckbox, IonDatetime, IonInput, IonItem, IonListHeader,
  IonSelect, IonSelectOption, IonItemGroup, IonTextarea } from "@ionic/react";
import { useState, type ReactNode } from "react";
import Editor from "../components/Editor";
import { CustomerEditor } from "./Customers";
import { PlaceEditor } from "./Locations";
import type { Service } from "../models/Service";
import { calendarMax, euro, local, newGuest, nextSlot, states, time, totals,
  type Discount, type Reservation, type Slot } from "../models/Reservation";

type Option = { id: number; name: string };
export type Catalogs = { customers: Option[]; places: Option[]; services: Service[] };
type Props = {
  initial: Reservation; rows: Reservation[]; catalogs: Catalogs; close: () => void;
  save: (row: Reservation) => void; busy: boolean; error: string;
};

function options(items: Option[], id?: number | null, label?: string) {
  const all = id && !items.some(i => i.id === id) ? [{ id, name: label + " (archivado)" }, ...items] : items;
  return all.map(o => <IonSelectOption key={o.id} value={o.id}>{o.name}</IonSelectOption>);
}
const select = { fill: "outline", labelPlacement: "stacked", className: "ion-margin-top" } as const;

function numberField(label: string, value: number | null, update: (value: number | null) => void, duration = false) {
  return <IonInput label={label} fill="outline" className="ion-margin-top" labelPlacement="stacked"
    type="number" min={0} step={duration ? "15" : "0.01"} value={value}
    placeholder={duration ? "Sin definir" : "Por valorar"} onIonInput={e => {
      const raw = e.detail.value;
      update(raw ? Number(raw) : null);
    }}/>;
}
function discount(item: Discount, update: (patch: Partial<Discount>) => void) {
  return <>
    <IonSelect interface="popover" {...select} label="Tipo de descuento" value={item.discount_type}
      onIonChange={e => update({discount_type: e.detail.value})}>
      <IonSelectOption value="FIXED">Importe fijo</IonSelectOption>
      <IonSelectOption value="PERCENT">Porcentaje</IonSelectOption>
    </IonSelect>
    {numberField(item.discount_type === "FIXED" ? "Descuento (€)" : "Descuento (%)",
      item.discount_value, value => update({ discount_value: value ?? 0 }))}
  </>;
}

function More({ label, children }: { label: string; children: ReactNode }) {
  return <IonAccordionGroup className="ion-margin-top">
    <IonAccordion>
      <IonItem slot="header" lines="none"><IonLabel className="ion-text-wrap">{label}</IonLabel></IonItem>
      <IonItemGroup slot="content" className="ion-padding-horizontal">{children}</IonItemGroup>
    </IonAccordion>
  </IonAccordionGroup>;
}

function Schedule({slot, change}: {slot: Slot; change: (data: Partial<Slot>) => void}) {
  const [open, toggle] = useState(false);
  const [day, clock] = local(slot.appointment_date).split("T");
  const [hour, minute] = clock.split(":");
  function schedule(date: string, h: string, m: string) {
    const value = new Date(date + "T" + h + ":" + m);
    if (!Number.isNaN(value.getTime())) change({appointment_date:value.toISOString()});
  }
  const numbers = (n: number, step: number) => Array.from({length:n}, (_, i) => {
    const text = String(i * step).padStart(2, "0");
    return <IonSelectOption key={text} value={text}>{text}</IonSelectOption>;
  });
  return <>
    <IonRow className="ion-align-items-end">
      <IonCol size="12" sizeSm="6">
        <IonButton className="booking-date" expand="block" fill="outline" aria-expanded={open} onClick={() => toggle(!open)}>
          {new Date(slot.appointment_date).toLocaleDateString("es-ES", {weekday:"short", day:"numeric", month:"short", year:"numeric"})}
        </IonButton>
      </IonCol>
      <IonCol><IonSelect interface="popover" {...select} label="Hora" value={hour}
        onIonChange={e => schedule(day, e.detail.value, minute)}>{numbers(24,1)}</IonSelect></IonCol>
      <IonCol><IonSelect interface="popover" {...select} label="Minutos" value={minute}
        onIonChange={e => schedule(day, hour, e.detail.value)}>{numbers(4,15)}</IonSelect></IonCol>
    </IonRow>
    {open && <IonDatetime presentation="date" locale="es-ES" firstDayOfWeek={1} max={calendarMax}
      value={day} onIonChange={e => {
        if (typeof e.detail.value === "string") {
          schedule(e.detail.value.slice(0,10), hour, minute);
          toggle(false);
        }
      }}/>}
    <IonItem lines="none"><IonLabel>Horario · {time(slot)}</IonLabel></IonItem>
  </>;
}

export default function BookingEditor({initial, rows, catalogs, close, save, busy, error}: Props) {
  const [row, setRow] = useState(initial);
  const [picker, setPicker] = useState<"place" | "owner" | number | null>(null);
  const [customers, setCustomers] = useState(catalogs.customers);
  const [places, setPlaces] = useState(catalogs.places);
  const [different, setDifferent] = useState(initial.participants[0].customer !== initial.customer);
  const amounts = totals(row);
  const patch = (data: Partial<Reservation>) => setRow({ ...row, ...data });
  function owner(id: number) {
    const first = row.participants[0];
    patch({customer: id, participants: different ? row.participants :
      [{ ...first, customer: id, appointments:first.appointments.map(s => ({ ...s, related_appointment:null })) }, ...row.participants.slice(1)]});
  }
  function participant(index: number, customer: number) {
    patch({participants: row.participants.map((g, i) => i !== index ? g :
      {...g, customer, appointments: g.appointments.map(s => ({ ...s, related_appointment: null }))})});
  }
  const action = { kind: "new" } as const;
  const dismiss = () => setPicker(null);
  return <>
    <Editor title={row.id ? "Reserva #" + row.id : "Nueva reserva"} close={close} submit={() => save(row)}
      confirm="Guardar" busy={busy} error={error}
      summary={<IonItem lines="none" color="light"><IonLabel className="ion-text-wrap">
        Total · {euro(amounts.total)} · Señal {euro(amounts.deposit)}
      </IonLabel></IonItem>}>
      <IonRow>
        <IonCol size="12" sizeSm="6">
          <IonSelect interface="popover" {...select} label="Responsable" placeholder="Elegir clienta" value={row.customer} onIonChange={e => owner(e.detail.value)}>
            {options(customers, row.customer, row.customer_name)}
          </IonSelect>
          <IonButton fill="clear" size="small" onClick={() => setPicker("owner")}>Nueva clienta</IonButton>
        </IonCol>
        <IonCol size="12" sizeSm="6">
          <IonSelect interface="popover" {...select} label="Ubicación" value={row.place ?? 0} onIonChange={e => patch({place: e.detail.value || null})}>
            <IonSelectOption value={0}>Por definir</IonSelectOption>
            {options(places, row.place, row.place_name)}
          </IonSelect>
          <IonButton fill="clear" size="small" onClick={() => setPicker("place")}>Nueva ubicación</IonButton>
        </IonCol>
      </IonRow>
      <IonCheckbox labelPlacement="end" checked={different} onIonChange={e => {
        setDifferent(e.detail.checked);
        if (!e.detail.checked) participant(0, row.customer);
      }}>La primera cita es para otra persona</IonCheckbox>
      {row.participants.map((g, i) => {
        const update = (data: Partial<typeof g>) => patch({ participants: row.participants.map((guest, index) =>
          i === index ? {...guest, ...data} : guest) });
        return <IonItemGroup key={i}>
          {row.participants.length > 1 && <IonListHeader color="light">
            {customers.find(c => c.id === g.customer)?.name || "Participante " + (i + 1)}
          </IonListHeader>}
          {(i > 0 || different) && <>
            <IonSelect interface="popover" {...select} label="Clienta" value={g.customer} onIonChange={e => participant(i, e.detail.value)}>
              {options(customers, g.customer, g.customer_name)}
            </IonSelect>
            <IonButton fill="clear" onClick={() => setPicker(i)}>Nueva clienta</IonButton>
          </>}
          {g.appointments.map((s, j) => {
            const key = i + "-" + j;
            const change = (data: Partial<Slot>) => update({appointments: g.appointments.map((slot, index) =>
              j === index ? {...slot, ...data} : slot)});
            const links = rows.flatMap(r => r.participants.filter(p => p.customer === g.customer)
              .flatMap(p => p.appointments.filter(a => a.id !== s.id)));
            return <IonItemGroup key={key}>
              {g.appointments.length > 1 && <IonListHeader>Cita {j + 1}</IonListHeader>}
              {s.id && <IonItem lines="none">{states[s.status]}</IonItem>}
              <IonSelect interface="popover" {...select} label="Servicio" value={s.service} onIonChange={e => {
                const service = catalogs.services.find(v => v.id === e.detail.value);
                if (service) change({ service: service.id, service_name: service.name,
                  price: service.default_price === null ? null : Number(service.default_price),
                  estimated_duration: service.default_duration || null, suggested_deposit: Number(service.default_deposit) });
              }}>{options(catalogs.services, s.service, s.service_name)}</IonSelect>
              <Schedule slot={s} change={change}/>
              <IonRow>
                <IonCol>{numberField("Duración (min)", s.estimated_duration, estimated_duration => change({estimated_duration}), true)}</IonCol>
                <IonCol>{numberField("Precio (€)", s.price, price => change({price}))}</IonCol>
              </IonRow>
              <More label={s.discount_value ? "Descuento aplicado · Prueba y notas" : "Descuento, prueba y notas"}>
              {discount(s, change)}
              <IonSelect interface="popover" {...select} label="Prueba o cita definitiva vinculada" value={s.related_appointment ?? 0}
                onIonChange={e => change({related_appointment: e.detail.value || null})}>
                <IonSelectOption value={0}>Sin vincular</IonSelectOption>
                {links.map(a => <IonSelectOption key={a.id} value={a.id}>{a.service_name} · {local(a.appointment_date).replace("T", " ")}</IonSelectOption>)}
              </IonSelect>
              <IonTextarea {...textProps} label="Observaciones privadas" value={s.other_details}
                onIonInput={e => change({other_details: e.detail.value ?? ""})}/>
              </More>
              {!s.id && g.appointments.length > 1 && <IonButton fill="clear" color="danger"
                onClick={() => update({appointments:g.appointments.filter(v => v !== s)})}>Quitar cita</IonButton>}
            </IonItemGroup>;
          })}
          {numberField("Desplazamiento (€) · 0 si es gratuito", g.travel_cost, travel_cost => update({travel_cost}))}
          <IonButton fill="clear" onClick={() => update({appointments:[...g.appointments, nextSlot(g.appointments[g.appointments.length-1])]})}>Añadir servicio</IonButton>
          {row.participants.length > 1 && g.appointments.every(s => !s.id) && <IonButton fill="clear" color="danger"
            onClick={() => {
              const remaining = row.participants.filter(v => v !== g);
              setDifferent(remaining[0].customer !== row.customer);
              patch({participants:remaining});
            }}>Quitar participante</IonButton>}
        </IonItemGroup>;
      })}
      <IonButton expand="block" fill="outline" onClick={() => {
        const last = row.participants.flatMap(g => g.appointments).sort((a,b) =>
          Date.parse(nextSlot(b).appointment_date) - Date.parse(nextSlot(a).appointment_date))[0];
        patch({participants:[...row.participants, {...newGuest(), appointments:[nextSlot(last)]}]});
      }}>Añadir participante</IonButton>
      <More label="Descuento global, señal y observaciones">
      {discount(row, patch)}
      <IonCheckbox className="ion-margin-top" checked={row.deposit_manual}
        onIonChange={e => patch({deposit_manual:e.detail.checked, deposit_amount:amounts.deposit})}>Personalizar señal</IonCheckbox>
      {row.deposit_manual && numberField("Señal (€)", row.deposit_amount, value => patch({deposit_amount:value ?? 0}))}
      <IonTextarea {...textProps} label="Observaciones de la reserva" value={row.other_details}
        onIonInput={e => patch({other_details:e.detail.value ?? ""})}/>
      </More>
    </Editor>
    {picker === "place" && <PlaceEditor action={action} close={dismiss} done={(_, place) => {
      if (place) {
        setPlaces([...places, place]);
        patch({place:place.id, place_name:place.name});
      }
      dismiss();
    }}/>}
    {(picker === "owner" || typeof picker === "number") && <CustomerEditor action={action} close={dismiss} done={(_, customer) => {
      if (customer) {
        setCustomers([...customers, {id:customer.id, name:customer.name + " " + customer.surname}]);
        if (picker === "owner") owner(customer.id);
        else participant(picker, customer.id);
      }
      dismiss();
    }}/>}
  </>;
}
const textProps = { fill:"outline", labelPlacement:"stacked", className:"ion-margin-top", autoGrow:true } as const;
