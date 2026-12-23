import {IonAlert, IonToast} from "@ionic/react";
import {useState} from "react";
import {euro, type Reservation} from "../models/Reservation";
import { ApiError, apiFetch } from "../services/api";
import { getServices } from "../services/serviceServices";
import BookingEditor, { type Catalogs } from "./BookingEditor";

export function problem(reason: unknown) {
  if (!(reason instanceof ApiError)) return "No se pudo conectar. Vuelve a intentarlo.";
  function messages(value: unknown): string {
    if (value && typeof value === "object") return Object.values(value).map(messages).filter(Boolean).join(" ");
    return String(value ?? "");
  }
  return messages(reason.details) || "Comprueba los datos de la reserva.";
}

export function useBookingEditor(rows:Reservation[], onSaved:(saved:Reservation, created:boolean)=>void) {
  const [catalogs, setCatalogs] = useState<Catalogs>({customers:[], places:[], services:[]});
  const [draft, setDraft] = useState<Reservation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [prompt, setPrompt] = useState<{row: Reservation; message: string; overlap: boolean} | null>(null);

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
      onSaved(saved, !row.id);
      setDraft(null);
      setNotice(saved.collected ? "Cobro registrado · " + euro(saved.collected) : "Reserva guardada.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 409 && e.details.overlap)
        setPrompt({row, message:String(e.details.overlap), overlap:true});
      else setError(problem(e));
    } finally { setBusy(false); }
  }

  const editor = <>
      {draft && <BookingEditor initial={draft} catalogs={catalogs} rows={rows} save={save} busy={busy} error={error}
        close={() => {setDraft(null); setError("");}}/>}
      {prompt && <IonAlert isOpen header={prompt.overlap ? "Solapamiento" : "Cambiar estado"} message={prompt.message}
        buttons={[{text:"Volver", role:"cancel"}, {text:prompt.overlap ? "Guardar igualmente" : "Continuar", role:"confirm"}]}
        onDidDismiss={e => {setPrompt(null); if (e.detail.role === "confirm") save(prompt.row, prompt.overlap); }}/>}
      <IonToast isOpen={!!notice} message={notice} duration={2000} onDidDismiss={() => setNotice("")}/>
  </>;
  return {editor,open,busy,draft,error,setError,setPrompt,setNotice};
}
