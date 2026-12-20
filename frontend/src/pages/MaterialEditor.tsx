import {
  IonAccordion, IonAccordionGroup, IonDatetime, IonInput, IonItem, IonNote, IonSelect,
  IonSelectOption, IonTextarea,
} from "@ionic/react";
import { useRef, useState } from "react";
import Editor from "../components/Editor";
import { local } from "../models/Reservation";
import { ApiError, apiFetch } from "../services/api";

const select = {interface:"popover", fill:"outline", labelPlacement:"stacked", className:"ion-margin-top"} as const;

export default function MaterialEditor({close, done}: {close: () => void; done: (date:string) => void}) {
  const today = local(new Date().toISOString()).slice(0,10);
  const [kind, setKind] = useState("EXPENSE");
  const [reason, setReason] = useState("RESTOCK");
  const [method, setMethod] = useState("CARD");
  const [description, describe] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef("");

  async function submit() {
    if (busy) return;
    const value = amount.trim().replace(",", ".");
    if (!description.trim()) return setError("Indica el material o concepto.");
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(value) || Number(value) <= 0)
      return setError("Indica un importe positivo con un máximo de dos decimales.");
    setBusy(true);
    setError("");
    try {
      key.current ||= crypto.randomUUID();
      await apiFetch("/dashboard/finances/materials/", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({request_id:key.current, kind, reason, description:description.trim(),
          amount:value, method, date, note}),
      });
      done(date);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 ? Object.values(e.details).flat().join(" ") :
        "No se pudo confirmar el registro. Reintenta con los mismos datos o revisa el historial.");
    } finally { setBusy(false); }
  }

  return <Editor title="Movimiento de materiales" submit={submit} close={close} busy={busy} error={error}
    confirm={kind === "EXPENSE" ? "Guardar gasto" : "Guardar ingreso"}>
    <IonNote>Registra solo importes que no estén incluidos en el cobro de una reserva.</IonNote>
    <IonSelect {...select} label="Movimiento" value={kind} onIonChange={e => setKind(e.detail.value)}>
      <IonSelectOption value="EXPENSE">Gasto</IonSelectOption>
      <IonSelectOption value="INCOME">Ingreso</IonSelectOption>
    </IonSelect>
    <IonSelect {...select} label="Motivo" value={reason} onIonChange={e => setReason(e.detail.value)}>
      <IonSelectOption value="RESTOCK">Reposición</IonSelectOption>
      <IonSelectOption value="WEAR">Desgaste</IonSelectOption>
    </IonSelect>
    <IonInput label="Material o concepto" labelPlacement="stacked" fill="outline" className="ion-margin-top"
      placeholder="Ej. Brochas" maxlength={180} value={description} onIonInput={e => describe(e.detail.value ?? "")}/>
    <IonInput label="Importe (€)" labelPlacement="stacked" fill="outline" className="ion-margin-top"
      inputmode="decimal" value={amount} onIonInput={e => setAmount(e.detail.value ?? "")}/>
    <IonSelect {...select} label="Método" value={method} onIonChange={e => setMethod(e.detail.value)}>
      <IonSelectOption value="CARD">Tarjeta</IonSelectOption>
      <IonSelectOption value="CASH">Efectivo</IonSelectOption>
      <IonSelectOption value="TRANSFER">Transferencia</IonSelectOption>
      <IonSelectOption value="BIZUM">Bizum</IonSelectOption>
      <IonSelectOption value="OTHER">Otro</IonSelectOption>
    </IonSelect>
    <IonAccordionGroup><IonAccordion>
      <IonItem slot="header">Fecha · {new Date(date+"T12:00").toLocaleDateString("es-ES")}</IonItem>
      <IonDatetime slot="content" presentation="date" locale="es-ES" firstDayOfWeek={1} value={date}
        max={today} onIonChange={e => { if (typeof e.detail.value === "string") setDate(e.detail.value.slice(0,10)); }}/>
    </IonAccordion></IonAccordionGroup>
    <IonTextarea label="Observaciones" labelPlacement="stacked" fill="outline" maxlength={500}
      value={note} onIonInput={e => setNote(e.detail.value ?? "")}/>
  </Editor>;
}
