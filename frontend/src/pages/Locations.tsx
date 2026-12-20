import { IonText, IonSelect, IonSelectOption } from "@ionic/react";
import { useEffect, useState } from "react";
import Catalog from "../components/Catalog";
import { normalize, useCatalog } from "../components/useCatalog";
import EditorModal from "../components/Editor";
import { useFields } from "../components/useFields";
import { ApiError, apiFetch } from "../services/api";


const kinds = {
  STUDIO: "Estudio propio", HOME: "Domicilio", HOTEL: "Hotel o alojamiento",
  VENUE: "Finca o lugar de celebración", OTHER: "Otros",
};
type Place = {
  id: number; kind: keyof typeof kinds; name: string; address: string;
  postal_code: string; city: string; province: string; other_details: string | null;
};
const filters = ["Disponibles", "Archivadas"] as const;
type Filter = typeof filters[number];
type Action = { kind: "new"; item?: undefined } |
  { kind: "edit" | "delete" | "restore"; item: Place };
const titles = { new: "Nueva ubicación", edit: "Editar ubicación", delete: "Archivar ubicación", restore: "Restaurar ubicación" };

export function PlaceEditor({ action, close, done }: {
  action: Action;
  close: () => void;
  done: (message: string, saved?: Place) => void;
}) {
  const { item, kind } = action;
  const { field, values } = useFields();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (busy) return;
    const url = item ? `/places/${item.id}/` : "/places/";
    setBusy(true);
    setError("");
    try {
      if (kind === "delete") {
        await apiFetch(url, { method: "DELETE" });
        done("Ubicación archivada.");
      } else if (kind === "restore") {
        await apiFetch(url + "restore/", { method: "POST" });
        done("Ubicación restaurada.");
      } else {
        const data = { name: item?.name ?? "", kind: item?.kind ?? "", address: item?.address ?? "", city: item?.city ?? "", province: item?.province ?? "", ...values };
        if ([data.name, data.kind, data.address, data.city, data.province].some(value => !String(value).trim())) {
          setBusy(false);
          return setError("Completa el nombre, el tipo, la dirección, la ciudad y la provincia.");
        }
        const saved = await apiFetch<Place>(url, {
          method: item ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        done("Ubicación guardada.", saved);
      }
    } catch (reason) {
      const details = reason instanceof ApiError ? Object.values(reason.details ?? {}).flat().join(" ") : "";
      setError(details || "No se pudo completar la operación. Vuelve a intentarlo.");
      setBusy(false);
    }
  }

  return (
    <EditorModal title={titles[kind]} busy={busy} error={error} close={close} submit={submit}
      danger={kind === "delete"} confirm={kind === "delete" ? "Archivar" : kind === "restore" ? "Restaurar" : "Guardar"}>
      {kind === "delete" ? <IonText>«{item.name}» dejará de estar disponible para nuevas citas. Se conservarán las citas existentes.</IonText> :
        kind === "restore" ? <IonText>¿Volver a ofrecer «{item.name}» para nuevas citas?</IonText> : <>
          {field("name", "Nombre", item?.name, { required: true, max: 100 })}
          {field("kind", "Tipo de ubicación", item?.kind, { required: true, choices: kinds })}
          {field("address", "Dirección", item?.address, { required: true })}
          {field("postal_code", "Código postal (opcional)", item?.postal_code, { max: 12 })}
          {field("city", "Ciudad", item?.city, { required: true, max: 100 })}
          {field("province", "Provincia", item?.province, { required: true, max: 100 })}
          {field("other_details", "Observaciones", item?.other_details, { multiline: true })}
        </>}
    </EditorModal>
  );
}

export default function Locations() {
  const { controls, action, setAction, done, revision, setStatus } = useCatalog<Filter, Action>(filters[0]);
  const { filter, query } = controls;
  const [places, setPlaces] = useState<Place[]>([]);
  const [type, setType] = useState("");
  const archived = filter === "Archivadas";

  useEffect(() => {
    let current = true;
    setStatus("loading");
    apiFetch<Place[]>(`/places/?archived=${archived}`).then(data => {
      if (current) { setPlaces(data); setStatus("ready"); }
    }).catch(() => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [archived, revision, setStatus]);

  const visible = places.filter(item =>
    (!type || type === item.kind) &&
    normalize([item.name, item.address, item.city, item.province, item.postal_code].join(" ")).includes(normalize(query.trim()))
  );

  return <Catalog {...controls} title="Ubicaciones" add="Añadir ubicación" filters={filters}
    items={visible} archived={archived} empty={query || type ? "No hay coincidencias." : archived ? "No hay ubicaciones archivadas." : "Añade tu primera ubicación."}
    create={() => setAction({ kind: "new" })} edit={item => setAction({ kind: "edit", item })}
    archive={item => setAction({ kind: "delete", item })} restore={item => setAction({ kind: "restore", item })}
    extra={<IonSelect fill="outline" aria-label="Filtrar por tipo" value={type} onIonChange={e => setType(e.detail.value)}
      cancelText="Cancelar" okText="Aceptar">
      <IonSelectOption value="">Todos los tipos</IonSelectOption>
      {Object.entries(kinds).map(([key, label]) => <IonSelectOption key={key} value={key}>{label}</IonSelectOption>)}
    </IonSelect>}
    name={item => item.name} badge={item => kinds[item.kind]}
    details={item => <>
      <IonText>{item.address}</IonText><IonText>{item.postal_code} {item.city} ({item.province})</IonText>
      {item.other_details && <IonText>{item.other_details}</IonText>}
    </>}>
    {action && <PlaceEditor action={action} close={() => setAction(null)} done={text => {
      done(text);
      if (action.kind === "new") { controls.select(filters[0]); setType(""); }
    }}/>}
  </Catalog>;
}
