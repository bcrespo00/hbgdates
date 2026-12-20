import { IonItem, IonText, IonListHeader } from "@ionic/react";
import { useEffect, useState } from "react";
import Catalog from "../components/Catalog";
import { normalize, useCatalog } from "../components/useCatalog";
import EditorModal from "../components/Editor";
import { useFields } from "../components/useFields";
import { ApiError, apiFetch } from "../services/api";
import { local, states, time, type Reservation, type Slot } from "../models/Reservation";




const skins = {
  OILY: "Grasa", DRY: "Seca", COMBINATION: "Mixta", ACNE_PRONE: "Con tendencia acneica",
  ROSACEA: "Rosácea", UNKNOWN: "Desconocida",
};
const contacts = { WHATSAPP: "WhatsApp", CALL: "Llamada", MAIL: "Correo electrónico" };
type Customer = {
  id: number; name: string; surname: string; email: string | null; phone_number: string | null;
  preferred_contact_type: keyof typeof contacts; skin_type: keyof typeof skins;
  has_previous_experience: boolean; allergies: string | null; routine: string | null;
  other_details: string | null;
};
const filters = ["Activas", "Archivadas"] as const;
type Filter = typeof filters[number];
type Action = { kind: "new"; item?: undefined } |
  { kind: "view" | "edit" | "delete" | "restore"; item: Customer };
const titles = { view: "Ficha de clienta", new: "Nueva clienta", edit: "Editar clienta", delete: "Archivar clienta", restore: "Restaurar clienta" };

export function CustomerEditor({ action, close, done }: {
  action: Action; close: () => void; done: (message: string, saved?: Customer) => void;
}) {
  const view = action.kind === "view";
  const { item, kind } = action;
  const { field, check, values } = useFields(view);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Slot[] | null>(null);
  useEffect(() => {
    if (!view || !item) return;
    let active = true;
    apiFetch<Reservation[]>("/reservations/?customer=" + item.id).then(rows => {
      if (active) setHistory(rows.flatMap(r => r.participants.filter(g => g.customer === item.id)
        .flatMap(g => g.appointments)).sort((a,b) => Date.parse(b.appointment_date) - Date.parse(a.appointment_date)));
    }).catch(() => { if (active) setError("No se pudo consultar el historial."); });
    return () => { active = false; };
  }, [view, item]);

  async function submit() {
    if (busy) return;
    if (view) return;
    const url = item ? `/customers/${item.id}/` : "/customers/";
    setBusy(true);
    setError("");
    try {
      if (kind === "delete") {
        await apiFetch(url, { method: "DELETE" });
        done("Clienta archivada.");
      } else if (kind === "restore") {
        await apiFetch(url + "restore/", { method: "POST" });
        done("Clienta restaurada.");
      } else {
        const data = { name: item?.name ?? "", surname: item?.surname ?? "", ...values };
        if (!String(data.name).trim() || !String(data.surname).trim()) {
          setBusy(false);
          return setError("Completa el nombre y los apellidos.");
        }
        const saved = await apiFetch<Customer>(url, {
          method: item ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...data, has_previous_experience: Boolean(values.has_previous_experience ?? item?.has_previous_experience) }),
        });
        done("Clienta guardada.", saved);
      }
    } catch (reason) {
      const details = reason instanceof ApiError ? Object.values(reason.details ?? {}).flat().join(" ") : "";
      setError(details || "No se pudo completar la operación. Vuelve a intentarlo.");
      setBusy(false);
    }
  }

  return (
    <EditorModal title={titles[kind]} busy={busy} error={error} close={close} submit={submit}
      danger={kind === "delete"} confirm={view ? undefined : kind === "delete" ? "Archivar" : kind === "restore" ? "Restaurar" : "Guardar"}>
      {kind === "delete" ? <IonText>¿Archivar a {item.name} {item.surname}? Conservarás sus datos y citas.</IonText> :
        kind === "restore" ? <IonText>¿Restaurar a {item.name} {item.surname}?</IonText> : <>
          <IonListHeader>Datos personales</IonListHeader>
          {field("name", "Nombre", item?.name, { required: true, max: 100 })}
          {field("surname", "Apellidos", item?.surname, { required: true, max: 100 })}
          <IonListHeader>Contacto</IonListHeader>
          {field("phone_number", "Teléfono", item?.phone_number, { type: "tel", max: 20 })}
          {field("email", "Correo electrónico", item?.email, { type: "email", max: 254 })}
          {field("preferred_contact_type", "Contacto preferido", item?.preferred_contact_type ?? "WHATSAPP", { choices: contacts })}
          <IonListHeader>Información de maquillaje</IonListHeader>
          {field("skin_type", "Tipo de piel", item?.skin_type ?? "UNKNOWN", { choices: skins })}
          {check("has_previous_experience", "Experiencia previa con maquillaje", item?.has_previous_experience ?? false)}
          {field("allergies", "Alergias", item?.allergies, { multiline: true })}
          {field("routine", "Rutina de cuidado facial", item?.routine, { multiline: true })}
          {field("other_details", "Observaciones", item?.other_details, { multiline: true })}
          {view && <>
            <IonListHeader>Historial de citas</IonListHeader>
            {!history && !error && <IonText>Cargando…</IonText>}
            {history?.length === 0 && <IonText>Sin citas registradas.</IonText>}
            {history?.map(slot => <IonItem key={slot.id}>
              {local(slot.appointment_date).slice(0,10)} · {time(slot)} · {slot.service_name} · {states[slot.status]}
            </IonItem>)}
          </>}
        </>}
    </EditorModal>
  );
}

export default function Customers() {
  const { controls, action, setAction, done, revision, setStatus } = useCatalog<Filter, Action>(filters[0]);
  const { filter, query } = controls;
  const [customers, setCustomers] = useState<Customer[]>([]);
  const archived = filter === "Archivadas";

  useEffect(() => {
    let current = true;
    setStatus("loading");
    apiFetch<Customer[]>(`/customers/?archived=${archived}`).then(data => {
      if (current) { setCustomers(data); setStatus("ready"); }
    }).catch(() => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [archived, revision, setStatus]);

  const visible = customers.filter(item =>
    normalize([item.name, item.surname, item.email, item.phone_number].join(" ")).includes(normalize(query.trim()))
  );

  return <Catalog {...controls} title="Clientas" add="Añadir clienta" filters={filters}
    items={visible} archived={archived} empty={query ? "No hay coincidencias." : archived ? "No hay clientas archivadas." : "Añade tu primera clienta."}
    create={() => setAction({ kind: "new" })} edit={item => setAction({ kind: "edit", item })}
    archive={item => setAction({ kind: "delete", item })} restore={item => setAction({ kind: "restore", item })}
    view={item => setAction({ kind: "view", item })}
    name={item => item.name + " " + item.surname} badge={item => skins[item.skin_type]}
    details={item => <>
      <IonText>{item.phone_number || "Sin teléfono"}</IonText>
      <IonText>{item.email || "Sin correo"}</IonText>
      <IonText>Prefiere {contacts[item.preferred_contact_type]}</IonText>
    </>}>
    {action && <CustomerEditor action={action} close={() => setAction(null)} done={text => {
      done(text);
      if (action.kind === "new") { controls.select(filters[0]); }
    }}/>}
  </Catalog>;
}
