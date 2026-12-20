import {
  IonAccordion, IonAccordionGroup, IonAlert, IonButton, IonCard, IonCardContent,
  IonCardHeader, IonCardSubtitle, IonCardTitle, IonCol, IonContent, IonDatetime, IonGrid,
  IonItem, IonNote, IonItemGroup, IonLabel, IonListHeader, IonPage, IonRow, IonSearchbar, IonSegment,
  IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonText, IonToast, useIonViewWillEnter,
} from "@ionic/react";
import { useCallback, useEffect, useRef, useState } from "react";
import Payments, { PaymentBadge } from "./Payments";
import PageHeader from "../components/PageHeader";
import { normalize } from "../components/useCatalog";
import { ApiError, apiFetch } from "../services/api";
import { getServices } from "../services/serviceServices";
import BookingEditor, { type Catalogs } from "./BookingEditor";
import { canChange, calendarMax, euro, groupChange, groupTime, groupStates, local, newBooking, states, time,
  type Reservation, type Slot, type Status } from "../models/Reservation";

const periods = ["Próximas", "Pasadas", "Todas"];
const actions: Partial<Record<Status, string>> = {
  CONFIRMED: "Confirmar", CANCELLED: "Cancelar", COMPLETED: "Completar", PENDING: "Recuperar",
};

function problem(reason: unknown) {
  if (!(reason instanceof ApiError)) return "No se pudo conectar. Vuelve a intentarlo.";
  function messages(value: unknown): string {
    if (value && typeof value === "object") return Object.values(value).map(messages).filter(Boolean).join(" ");
    return String(value ?? "");
  }
  return messages(reason.details) || "Comprueba los datos de la reserva.";
}

export default function Appointments() {
  const [rows, setRows] = useState<Reservation[]>([]);
  const [paymentId, setPaymentId] = useState<number>();
  const paymentRow = rows.find(row => row.id === paymentId);
  const updatePayment = useCallback((updated: Reservation) => {
    setRows(previous => previous.map(r => r.id === updated.id ? updated : r));
  }, []);
  const [catalogs, setCatalogs] = useState<Catalogs>({customers:[], places:[], services:[]});
  const [draft, setDraft] = useState<Reservation | null>(null);
  const [query, search] = useState("");
  const [period, setPeriod] = useState(periods[0]);
  const [date, setDate] = useState("");
  const [filter, setFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  const entered = useRef(false);
  useIonViewWillEnter(() => {
    if (entered.current) refresh(n => n + 1);
    entered.current = true;
  });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [prompt, setPrompt] = useState<{row: Reservation; message: string; overlap: boolean} | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError("");
    apiFetch<Reservation[]>("/reservations/").then(data => {
      if (current && Array.isArray(data)) setRows(data);
    }).catch(e => { if (current) setError(problem(e)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [revision]);

  async function open(row: Reservation) {
    setBusy(true);
    setError("");
    try {
      const [customers, places, services] = await Promise.all([
        apiFetch<{id:number; name:string; surname:string}[]>("/customers/"),
        apiFetch<{id:number; name:string; city:string}[]>("/places/"), getServices(),
      ]);
      setCatalogs({services, customers:customers.map(c => ({id:c.id, name:c.name + " " + c.surname})),
        places:places.map(p => ({id:p.id, name:p.name + " · " + p.city}))});
      setDraft(row);
    } catch (e) { setError(problem(e)); }
    finally { setBusy(false); }
  }

  async function save(row: Reservation, allow = false) {
    if (busy) return;
    setError("");
    if (!row.customer || row.participants.some(g => !g.customer || g.appointments.some(a => !a.service))) {
      setError("Selecciona responsable, clienta y servicio para cada cita.");
      return;
    }
    setBusy(true);
    try {
      const saved = await apiFetch<Reservation & {collected?: number}>(row.id ? "/reservations/" + row.id + "/" : "/reservations/", {
        method: row.id ? "PUT" : "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({...row, allow_overlap:allow}),
      });
      setRows(previous => [...previous.filter(r => r.id !== saved.id), saved]);
      setDraft(null);
      setNotice(saved.collected ? "Cobro registrado · " + euro(saved.collected) : "Reserva guardada.");
      if (!row.id) { setFilter(""); search(""); setDate(""); setPeriod("Todas"); }
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.details.overlap)
        setPrompt({row, message:String(e.details.overlap), overlap:true});
      else setError(problem(e));
    } finally { setBusy(false); }
  }

  function change(row: Reservation, slot: Slot | null, status: Status) {
    const next = slot ? {...row, participants:row.participants.map(g => ({...g,
      appointments:g.appointments.map(a => a.id === slot.id ? {...a, status} : a)}))} : groupChange(row, status);
    const count = row.participants.flatMap(g => g.appointments).filter(s => canChange(s.status, status)).length;
    const target = slot ? "esta cita" : count === 1 ? "1 cita del grupo" : count + " citas del grupo";
    const warning = status === "COMPLETED"
      ? " Se registrará como cobrado el saldo pendiente de las citas completadas, descontando los pagos anteriores."
      : status === "CANCELLED" && row.payments?.paid
      ? " Los cobros se conservan. Cualquier devolución se registra manualmente en Gestionar pagos." : "";
    setPrompt({ row:next, message:"¿" + actions[status] + " " + target + "?" + warning, overlap:false });
  }

  const entries = rows.flatMap(row => row.participants.flatMap(guest => guest.appointments.map(slot =>
    ({row, guest, slot, day:local(slot.appointment_date).slice(0,10)}))));
  const visible = entries.filter(({row, guest, slot, day}) => {
    const past = Date.parse(slot.appointment_date) + (slot.estimated_duration ?? 0) * 60000 < Date.now();
    return (!date || day === date) && (period === "Todas" || (period === "Pasadas") === past)
      && (!filter || filter === slot.status)
      && normalize([row.customer_name, guest.customer_name, row.place_name, slot.service_name].join(" "))
        .includes(normalize(query.trim()));
  }).sort((a,b) => (period === "Pasadas" ? -1 : 1) * (Date.parse(a.slot.appointment_date) - Date.parse(b.slot.appointment_date)));
  const days = new Map<string, Map<Reservation, typeof visible>>();
  for (const entry of visible) {
    const groups = days.get(entry.day) ?? new Map<Reservation, typeof visible>();
    if (!groups.has(entry.row)) groups.set(entry.row, []);
    groups.get(entry.row)!.push(entry);
    days.set(entry.day, groups);
  }

  function renderReservation(list: typeof visible) {
    const {row} = list[0];
    const count = row.participants.reduce((sum, g) => sum + g.appointments.length, 0);
    const grouped = count > 1;
    const amounts = "Total " + euro(row.total ?? null)
      + (row.status === "CANCELLED" ? "" : " · Señal " + euro(row.deposit_amount))
      + (row.payments ? " · Cobrado " + euro(row.payments.paid) + " · Pendiente " + euro(row.payments.due) : "");
    const manage = <IonButton expand="block" fill="clear" onClick={() => setPaymentId(row.id)}>Gestionar pagos</IonButton>;
    const edit = <IonButton expand="block" fill="outline" onClick={() => open(row)}>Ver y editar reserva</IonButton>;
    const cards = (
      <IonRow>{list.map(({guest, slot}) => <IonCol size="12" sizeXl="6" key={slot.id}>
        <IonCard>
          <IonCardHeader>
            <IonCardSubtitle>{time(slot)} · {states[slot.status]}</IonCardSubtitle>
            <IonCardTitle>{guest.customer_name} · {slot.service_name}</IonCardTitle>
          </IonCardHeader>
          <IonCardContent>
            <IonText>{row.place_name || "Ubicación por definir"} · {euro(slot.price)}</IonText>
            {!grouped && <>
              <IonText>Reserva #{row.id} · {row.customer_name}</IonText>
              <IonText>{amounts}</IonText>
              <PaymentBadge balance={row.payments}/>
              {manage}
            </>}
            {entries.filter(e => e.slot.id === slot.related_appointment || e.slot.related_appointment === slot.id)
              .map(e => <IonButton key={e.slot.id} fill="clear" onClick={() => open(e.row)}>
                Vinculada · {e.day} · {e.slot.service_name}
              </IonButton>)}
            {!grouped && edit}
            {(["CONFIRMED","COMPLETED","CANCELLED","PENDING"] as Status[]).map(status =>
              canChange(slot.status, status) &&
              <IonButton key={status} size="small" fill="clear" onClick={() => change(row,slot,status)}>{actions[status]}</IonButton>)}
          </IonCardContent>
        </IonCard>
      </IonCol>)}</IonRow>
    );
    if (!grouped) return <IonItemGroup key={row.id}>{cards}</IonItemGroup>;
    return (
      <IonAccordionGroup key={row.id}>
        <IonAccordion value={String(row.id)}>
          <IonItem slot="header" lines="none">
            <IonLabel className="ion-text-wrap">
              <IonText color="primary">Reserva #{row.id} · {row.customer_name}</IonText>
              <IonText> · {list.length === count ? count + " citas" : list.length + " de " + count + " citas"}</IonText>
              <IonText> · {row.status && groupStates[row.status]}</IonText>
              <IonNote className="reservation-summary">{groupTime(row, list[0].day)} · {row.place_name || "Ubicación por definir"}</IonNote>
              <PaymentBadge balance={row.payments}/>
            </IonLabel>
          </IonItem>
          <IonItemGroup slot="content">
            <IonItem lines="none"><IonLabel className="ion-text-wrap">{amounts}</IonLabel></IonItem>
            {manage}
            {cards}
            {edit}
            {Object.entries(actions).filter(([k]) => row.participants.some(g =>
              g.appointments.some(a => canChange(a.status, k as Status)))).map(([k,label]) => <IonButton key={k} size="small" fill="clear"
              onClick={() => change(row,null,k as Status)}>{label} grupo</IonButton>)}
          </IonItemGroup>
        </IonAccordion>
      </IonAccordionGroup>
    );
  }

  return <IonPage>
    <PageHeader title="Mis citas"/>
    <IonContent>
      <IonGrid className="hbg-main ion-padding">
        <IonRow className="ion-align-items-center list-controls">
          <IonCol size="12" sizeXl="auto"><IonSegment scrollable value={period} aria-label="Periodo"
            onIonChange={e => setPeriod(String(e.detail.value))}>
            {periods.map(p => <IonSegmentButton key={p} value={p}><IonLabel>{p}</IonLabel></IonSegmentButton>)}
          </IonSegment></IonCol>
          <IonCol size="12" sizeMd="4" sizeXl="3">
            <IonSelect interface="popover" fill="outline" aria-label="Filtrar por estado" value={filter}
              onIonChange={e => setFilter(e.detail.value)}>
              <IonSelectOption value="">Todos los estados</IonSelectOption>
              {Object.entries(states).map(([v,label]) => <IonSelectOption key={v} value={v}>{label}</IonSelectOption>)}
            </IonSelect>
          </IonCol>
          <IonCol><IonSearchbar aria-label="Buscar citas" placeholder="Clienta, servicio o ubicación"
            value={query} onIonInput={e => search(e.detail.value ?? "")}/></IonCol>
          <IonCol size="auto"><IonButton disabled={busy} onClick={() => open(newBooking())}>Nueva reserva</IonButton></IonCol>
        </IonRow>
        <IonAccordionGroup>
          <IonAccordion value="date">
            <IonItem slot="header" lines="none"><IonLabel>{date || "Filtrar por fecha"}</IonLabel></IonItem>
            <IonItemGroup slot="content">
              <IonDatetime max={calendarMax} presentation="date" locale="es-ES" firstDayOfWeek={1} value={date || undefined}
                onIonChange={e => { setDate(String(e.detail.value ?? "").slice(0,10)); setPeriod("Todas"); }}/>
              <IonButton fill="clear" onClick={() => setDate("")}>Todas las fechas</IonButton>
            </IonItemGroup>
          </IonAccordion>
        </IonAccordionGroup>
        {error && !draft && <IonItem><IonText role="alert" color="danger">{error}</IonText>
          <IonButton slot="end" onClick={() => refresh(n => n+1)}>Actualizar</IonButton></IonItem>}
        {loading || (busy && !draft) ? <IonSpinner/> : !visible.length && !error ?
          <IonCard><IonCardContent>No hay citas para esta selección.</IonCardContent></IonCard> :
          [...days].map(([day, list]) => <IonItemGroup key={day}>
            <IonListHeader>{new Date(day + "T12:00").toLocaleDateString("es-ES", {dateStyle:"full"})}</IonListHeader>
            {[...list.values()].map(renderReservation)}
          </IonItemGroup>)}
      </IonGrid>
      {paymentRow && <Payments row={paymentRow} close={() => setPaymentId(undefined)} update={updatePayment}
        done={() => { setPaymentId(undefined); setNotice("Movimiento registrado."); }}/>}
      {draft && <BookingEditor initial={draft} catalogs={catalogs} rows={rows} save={save} busy={busy} error={error}
        close={() => {setDraft(null); setError("");}}/>}
      {prompt && <IonAlert isOpen header={prompt.overlap ? "Solapamiento" : "Cambiar estado"} message={prompt.message}
        buttons={[{text:"Volver", role:"cancel"}, {text:prompt.overlap ? "Guardar igualmente" : "Continuar", role:"confirm"}]}
        onDidDismiss={e => {setPrompt(null); if (e.detail.role === "confirm") save(prompt.row, prompt.overlap); }}/>}
      <IonToast isOpen={!!notice} message={notice} duration={2000} onDidDismiss={() => setNotice("")}/>
    </IonContent>
  </IonPage>;
}
