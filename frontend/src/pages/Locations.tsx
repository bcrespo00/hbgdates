import { IonContent, IonPage, IonToast } from "@ionic/react";
import PageHeader from "../components/PageHeader";
import { Pencil, Plus, Search, Archive, Undo2, X, MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, apiFetch } from "../services/api";
import "./Services.css";

const kinds = {
  STUDIO: "Estudio propio", HOME: "Domicilio", HOTEL: "Hotel o alojamiento",
  VENUE: "Finca o lugar de celebración", OTHER: "Otros",
};
const options = Object.entries(kinds).map(([key, label]) =>
  <option key={key} value={key}>{label}</option>
);
type Place = {
  id: number; kind: keyof typeof kinds; name: string; address: string;
  postal_code: string; city: string; province: string; other_details: string | null;
};
const filters = ["Disponibles", "Archivadas"] as const;
type Filter = typeof filters[number];
type Action = { kind: "new"; item?: undefined } |
  { kind: "edit" | "delete" | "restore"; item: Place };
const titles = { new: "Nueva ubicación", edit: "Editar ubicación", delete: "Archivar ubicación", restore: "Restaurar ubicación" };
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function Editor({ action, close, done }: {
  action: Action;
  close: () => void;
  done: (message: string) => void;
}) {
  const { item, kind } = action;
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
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
        const data = Object.fromEntries(values);
        if (["name", "address", "city", "province"].some(key => !String(data[key]).trim())) {
          setBusy(false);
          return setError("Completa el nombre, la dirección, la ciudad y la provincia.");
        }
        await apiFetch(url, {
          method: item ? "PUT" : "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
        done("Ubicación guardada.");
      }
    } catch (reason) {
      const details = reason instanceof ApiError ? Object.values(reason.details ?? {}).flat().join(" ") : "";
      setError(details || "No se pudo completar la operación. Vuelve a intentarlo.");
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="svc-dialog" aria-labelledby="place-title"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
      <form onSubmit={submit}>
        <header><h2 id="place-title">{titles[kind]}</h2>
          <button type="button" className="svc-icon" aria-label="Cerrar" disabled={busy} onClick={close}><X size={20}/></button>
        </header>
        {kind === "delete" ? <p>«{item.name}» dejará de estar disponible para nuevas citas. Se conservarán las citas existentes.</p> :
          kind === "restore" ? <p>¿Volver a ofrecer «{item.name}» para nuevas citas?</p> : <>
          <label>Nombre<input name="name" required maxLength={100} defaultValue={item?.name}/></label>
          <label>Tipo de ubicación<select required name="kind" defaultValue={item?.kind ?? ""}>
            <option value="" disabled>Selecciona un tipo</option>{options}
          </select></label>
          <label>Dirección<input name="address" required defaultValue={item?.address}/></label>
          <div className="svc-fields">
            <label>Código postal (opcional)<input name="postal_code" maxLength={12} defaultValue={item?.postal_code}/></label>
            <label>Ciudad<input name="city" required maxLength={100} defaultValue={item?.city}/></label>
          </div>
          <label>Provincia<input name="province" required maxLength={100} defaultValue={item?.province}/></label>
          <label>Observaciones<textarea name="other_details" rows={2} defaultValue={item?.other_details ?? ""}/></label>
        </>}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={close}>Cancelar</button>
          <button type="submit" className={kind === "delete" ? "svc-danger" : "hbg-primary"} disabled={busy}>
            {busy ? "Procesando…" : kind === "delete" ? "Archivar" : kind === "restore" ? "Restaurar" : "Guardar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

export default function Locations() {
  const [filter, setFilter] = useState<Filter>("Disponibles");
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [type, setType] = useState("");
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const archived = filter === "Archivadas";

  useEffect(() => {
    let current = true;
    setStatus("loading");
    apiFetch<Place[]>(`/places/?archived=${archived}`).then(data => {
      if (current) { setPlaces(data); setStatus("ready"); }
    }).catch(() => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [archived, revision]);

  const visible = places.filter(item =>
    (!type || type === item.kind) &&
    normalize([item.name, item.address, item.city, item.province, item.postal_code].join(" ")).includes(normalize(query.trim()))
  );

  return (
    <IonPage className="hbg-page svc">
      <PageHeader />
      <IonContent>
        <main className="hbg-main">
          <header><h1>Ubicaciones</h1>
            {!archived && <button className="hbg-primary" onClick={() => setAction({ kind: "new" })}><Plus size={18}/>Añadir ubicación</button>}
          </header>
          <div className="svc-controls">
            <nav aria-label="Filtrar ubicaciones">{filters.map(label =>
              <button key={label} aria-pressed={filter === label} onClick={() => { setFilter(label); setQuery(""); }}>{label}</button>
            )}</nav>
            <select className="hbg-field" aria-label="Filtrar por tipo" value={type} onChange={e => setType(e.target.value)}>
              <option value="">Todos los tipos</option>{options}
            </select>
            <label className="hbg-field svc-search"><Search size={18}/><input aria-label="Buscar ubicaciones" type="search" placeholder="Buscar ubicaciones" value={query} onChange={e => setQuery(e.target.value)}/></label>
          </div>
          {status === "loading" ? <p role="status">Cargando ubicaciones…</p> :
            status === "error" ? <div role="alert">No se pudieron cargar las ubicaciones. <button onClick={() => refresh(n => n + 1)}>Reintentar</button></div> :
            !visible.length ? <div className="hbg-card svc-empty"><MapPin size={32}/><p>{query || type ? "No hay coincidencias." : archived ? "No hay ubicaciones archivadas." : "Añade tu primera ubicación."}</p></div> :
            <div className="svc-grid">{visible.map(item =>
              <article className="hbg-card" key={item.id}>
                <span className={archived ? "" : "svc-live"}>{kinds[item.kind]}</span>
                <h2>{item.name}</h2>
                <p>{item.address}<br/>{item.postal_code} {item.city} ({item.province})</p>
                {item.other_details && <small>{item.other_details}</small>}
                <footer>{archived ?
                  <button onClick={() => setAction({ kind: "restore", item })}><Undo2 size={16}/>Restaurar</button> : <>
                    <button onClick={() => setAction({ kind: "edit", item })}><Pencil size={16}/>Editar</button>
                    <button className="svc-icon" aria-label={"Archivar " + item.name} onClick={() => setAction({ kind: "delete", item })}><Archive size={17}/></button>
                  </>}</footer>
              </article>
            )}</div>}
        </main>
        {action && <Editor action={action} close={() => setAction(null)} done={text => {
          setAction(null); setMessage(text); refresh(n => n + 1);
          if (action.kind === "new") { setFilter("Disponibles"); setType(""); setQuery(""); }
        }}/>}
        <IonToast isOpen={!!message} message={message} duration={2300} onDidDismiss={() => setMessage("")}/>
      </IonContent>
    </IonPage>
  );
}
