import {
  IonAccordion, IonAccordionGroup, IonBadge, IonButton, IonButtons, IonContent, IonDatetime,
  IonFooter, IonHeader, IonInput, IonItem, IonLabel, IonList, IonListHeader, IonModal,
  IonNote, IonSelect, IonSelectOption, IonSpinner, IonText, IonTextarea, IonTitle, IonToolbar,
} from "@ionic/react";
import { useEffect, useRef, useState } from "react";
import { euro, local, type PaymentSummary, type Reservation } from "../models/Reservation";
import { ApiError, apiFetch } from "../services/api";

const kinds = { DEPOSIT:"Señal", PAYMENT:"Cobro", REFUND:"Devolución" };
const methods = { BIZUM:"Bizum", CASH:"Efectivo", TRANSFER:"Transferencia", CARD:"Tarjeta", OTHER:"Otro" };
const labels = {
  DEPOSIT_DUE:"Señal pendiente", UNPAID:"Pendiente de pago", PAID:"Cobrado",
  PARTIAL:"Pago parcial", CREDIT:"Saldo a favor", PROVISIONAL:"Sin precio",
  RETAINED:"Señal retenida", CANCELLED:"Sin saldo",
};
type Kind = keyof typeof kinds;
type Method = keyof typeof methods;
type Movement = { id:number; kind:Kind; method:Method; amount:number; note:string; date:string };
type Ledger = { reservation:Reservation; history:Movement[] };
type Props = { row: Reservation; close: () => void; update: (row:Reservation) => void; done: () => void };

function today() { return local(new Date().toISOString()).slice(0,10); }
function displayDate(value: string) { return new Date(value + "T12:00").toLocaleDateString("es-ES"); }

export function PaymentBadge({balance}: {balance?: PaymentSummary}) {
  if (!balance) return null;
  const color = balance.deposit_due ? "warning" : balance.state === "PAID" ? "success" : "primary";
  return <IonBadge color={color}>{labels[balance.state]}
    {balance.deposit_due > 0 && " · " + euro(balance.deposit_due)}
    {balance.state === "RETAINED" && " · " + euro(balance.retained)}
  </IonBadge>;
}

export default function Payments({row, close, update, done}: Props) {
  const url = "/reservations/" + row.id + "/payments/";
  const [history, setHistory] = useState<Movement[] | null>(null);
  const [retry, reload] = useState(0);
  const [kind, setKind] = useState<Kind>("PAYMENT");
  const [method, setMethod] = useState<Method>("BIZUM");
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const requestId = useRef("");
  const balance = row.payments;
  const cancelled = row.status === "CANCELLED";
  const canCharge = !cancelled && !!balance && balance.due > 0;
  const canRefund = !!balance && balance.paid > 0;
  const refund = kind === "REFUND";
  const showForm = refund ? canRefund : canCharge;
  const limit = balance ? (refund ? balance.paid : balance.due) : 0;
  const suggested = refund ? balance?.credit || limit :
    kind === "DEPOSIT" && balance?.deposit_due ? Math.min(balance.deposit_due, limit) : limit;
  const value = amount.trim().replace(",", ".");
  const exceeds = Number(value) > limit;
  const limitMessage = refund ? "La devolución supera el importe neto cobrado." :
    "El importe supera el saldo pendiente de " + euro(limit) + ".";

  useEffect(() => {
    let active = true;
    setError("");
    apiFetch<Ledger>(url).then(data => {
      if (!active) return;
      update(data.reservation);
      setHistory(data.history);
      const current = data.reservation.payments;
      setKind(current?.credit || current?.retained ? "REFUND" :
        current?.deposit_due ? "DEPOSIT" : "PAYMENT");
    }).catch(() => { if (active) setError("No se pudo consultar el historial."); });
    return () => { active = false; };
  }, [url, retry, update]);

  async function submit() {
    if (busy || !history || !balance || !showForm || exceeds) return;
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(value) || Number(value) <= 0)
      return setError("Indica un importe positivo con un máximo de dos decimales.");
    setBusy(true);
    setError("");
    try {
      requestId.current ||= crypto.randomUUID();
      const data = await apiFetch<Ledger>(url, {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({kind, method, amount:value, date, note, request_id:requestId.current}),
      });
      update(data.reservation);
      setBusy(false);
      done();
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 400 ?
        Object.values(reason.details).flat().join(" ") :
        "No se pudo confirmar el registro. Reintenta con los mismos datos o revisa el historial.");
    } finally { setBusy(false); }
  }

  return <IonModal isOpen aria-label="Gestionar pagos" canDismiss={!busy} onDidDismiss={close}>
    <IonHeader><IonToolbar>
      <IonTitle>Pagos · Reserva #{row.id}</IonTitle>
      <IonButtons slot="end"><IonButton disabled={busy} onClick={close}>Cerrar</IonButton></IonButtons>
    </IonToolbar></IonHeader>
    <IonContent className="ion-padding">
      {!history || !balance ? error ? <IonButton onClick={() => reload(n => n+1)}>Reintentar</IonButton> :
        <IonSpinner aria-label="Cargando pagos"/> : <>
        <IonItem lines="none"><IonLabel className="ion-text-wrap">{row.customer_name}</IonLabel>
          <PaymentBadge balance={balance}/></IonItem>
        <IonItem><IonLabel>Total</IonLabel>{euro(row.total ?? null)}</IonItem>
        <IonItem><IonLabel>Cobrado neto</IonLabel>{euro(balance.paid)}</IonItem>
        {!cancelled && <IonItem><IonLabel>Señal acordada</IonLabel>{euro(row.deposit_amount)}</IonItem>}
        {balance.retained > 0 && <IonItem><IonLabel>Señal retenida</IonLabel>{euro(balance.retained)}</IonItem>}
        <IonItem color="light"><IonLabel>{balance.credit ? "Saldo a favor" : "Pendiente"}</IonLabel>
          {euro(balance.credit || balance.due)}</IonItem>
        {!canCharge && !refund && <>
          <IonItem lines="none"><IonLabel className="ion-text-wrap">No hay saldo pendiente de cobro.</IonLabel></IonItem>
          {canRefund && <IonButton fill="clear" onClick={() => setKind("REFUND")}>Gestionar devolución</IonButton>}
        </>}
        {showForm && <>
        <IonListHeader>{canCharge ? "Registrar movimiento" : "Devolución manual"}</IonListHeader>
        <IonNote>Registro manual. La aplicación no cobra ni devuelve dinero.</IonNote>
        {canCharge && <IonSelect interface="popover" {...select} label="Concepto" value={kind} onIonChange={e => {
          setKind(e.detail.value); setAmount(""); setError("");
        }}>
          {Object.entries(kinds).filter(([v]) => v !== "REFUND" || canRefund)
            .map(([v,label]) => <IonSelectOption key={v} value={v}>{label}</IonSelectOption>)}
        </IonSelect>}
        <IonInput label="Importe (€)" inputmode="decimal" fill="outline" labelPlacement="stacked" className="ion-margin-top"
          value={amount} placeholder="0,00" onIonInput={e => { setAmount(e.detail.value ?? ""); setError(""); }}/>
        <IonButton size="small" fill="clear" onClick={() => {
          setAmount(suggested.toFixed(2).replace(".", ","));
          setError("");
        }}>Usar {euro(suggested)}</IonButton>
        <IonSelect interface="popover" {...select} label="Método" value={method} onIonChange={e => setMethod(e.detail.value)}>
          {Object.entries(methods).map(([v,label]) => <IonSelectOption key={v} value={v}>{label}</IonSelectOption>)}
        </IonSelect>
        <IonAccordionGroup><IonAccordion>
          <IonItem slot="header">Fecha · {displayDate(date)}</IonItem>
          <IonDatetime slot="content" presentation="date" locale="es-ES" firstDayOfWeek={1} value={date} max={today()}
            onIonChange={e => { if (typeof e.detail.value === "string") setDate(e.detail.value.slice(0,10)); }}/>
        </IonAccordion></IonAccordionGroup>
        <IonTextarea label="Observaciones" labelPlacement="stacked" fill="outline" maxlength={500}
          value={note} onIonInput={e => setNote(e.detail.value ?? "")}/>
        </>}
        <IonListHeader>Historial de movimientos</IonListHeader>
        {!history.length && <IonNote>Sin movimientos registrados.</IonNote>}
        <IonList>{history.map(m => <IonItem key={m.id}>
          <IonLabel className="ion-text-wrap">{displayDate(m.date)} · {kinds[m.kind]} · {methods[m.method]}
            {m.note && <IonNote> · {m.note}</IonNote>}</IonLabel>
          <IonText slot="end" color={m.kind === "REFUND" ? "danger" : "primary"}>
            {euro(m.kind === "REFUND" ? -m.amount : m.amount)}
          </IonText>
        </IonItem>)}</IonList>
      </>}
    </IonContent>
    <IonFooter>
      {(error || exceeds) && <IonItem><IonText role="alert" color="danger">{exceeds ? limitMessage : error}</IonText></IonItem>}
      {history && showForm && <IonToolbar><IonButton expand="block" disabled={busy || exceeds || !amount} onClick={submit}
        color={kind === "REFUND" ? "danger" : "primary"}>
        {busy ? "Guardando…" : "Registrar " + kinds[kind].toLowerCase()}
      </IonButton></IonToolbar>}
    </IonFooter>
  </IonModal>;
}
const select = {fill:"outline", labelPlacement:"stacked", className:"ion-margin-top"} as const;
