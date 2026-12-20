import { IonContent, IonPage, IonToast } from "@ionic/react";
import PageHeader from "../components/PageHeader";
import { Clock3, Pencil, Plus, Search, Trash2, Undo2, X, Flower2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import type { Service } from "../models/Service";
import { ApiError } from "../services/api";
import { deleteService, getServices, restoreService, saveService } from "../services/serviceServices";
import "./Services.css";

const filters = ["Todos", "Activos", "Inactivos", "Papelera"] as const;
type Filter = typeof filters[number];
type Action = { kind: "new"; item?: undefined } |
  { kind: "edit" | "delete" | "restore"; item: Service };
const titles = { new: "Nuevo servicio", edit: "Editar servicio", delete: "Eliminar servicio", restore: "Recuperar servicio" };
const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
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
    const field = (key: string) => String(values.get(key) ?? "").trim();
    const name = field("name");
    if (kind !== "delete" && !name) return setError("Indica el nombre del servicio.");
    const price = field("price").replace(",", ".");
    const deposit = field("deposit").replace(",", ".") || "0";
    if (price && Number(deposit) > Number(price)) return setError("La señal supera el precio.");
    setBusy(true);
    setError("");
    try {
      if (kind === "delete") {
        await deleteService(item.id);
        done("Servicio enviado a la papelera.");
      } else if (kind === "restore") {
        await restoreService(item.id, name);
        done("Servicio recuperado.");
      } else {
        await saveService({
          name, description: field("description") || null,
          default_price: price || null, default_deposit: deposit,
          default_duration: field("duration") ? Number(field("duration")) : null,
          is_active: values.has("active"),
        }, item?.id);
        done("Servicio guardado.");
      }
    } catch (reason) {
      const details = reason instanceof ApiError ? Object.values(reason.details ?? {}).flat().join(" ") : "";
      setError(details || "No se pudo completar la operación. Vuelve a intentarlo.");
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className="svc-dialog" aria-labelledby="svc-title"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
      <form onSubmit={submit}>
        <header><h2 id="svc-title">{titles[kind]}</h2>
          <button type="button" className="svc-icon" aria-label="Cerrar" disabled={busy} onClick={close}><X size={20}/></button>
        </header>
        {kind === "delete" ? <p>«{item.name}» pasará a la papelera. Las citas existentes se conservarán y podrás recuperar el servicio.</p> :
          <label>Nombre del servicio<input required maxLength={100} name="name" defaultValue={item?.name} placeholder="Ej. Maquillaje de invitada"/></label>}
        {(kind === "edit" || kind === "new") && <>
          <label>Descripción<textarea name="description" rows={3} defaultValue={item?.description ?? ""} placeholder="¿Qué incluye?"/></label>
          <div className="svc-fields">
            <label>Precio (€)<input name="price" inputMode="decimal" pattern="[0-9]{1,8}([.,][0-9]{1,2})?" title="Importe positivo o cero, con hasta dos decimales" placeholder="Sin definir" defaultValue={item?.default_price ?? ""}/></label>
            <label>Señal (€)<input name="deposit" inputMode="decimal" pattern="[0-9]{1,8}([.,][0-9]{1,2})?" title="Importe positivo o cero, con hasta dos decimales" placeholder="0,00" defaultValue={item?.default_deposit ?? ""}/></label>
          </div>
          <label>Duración (minutos)<input name="duration" type="number" step={15} min={0} defaultValue={item?.default_duration ?? ""} placeholder="Intervalos de 15 minutos"/></label>
          <label className="svc-check"><input type="checkbox" name="active" defaultChecked={item?.is_active ?? true}/>Disponible para nuevas citas</label>
        </>}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" disabled={busy} onClick={close}>Cancelar</button>
          <button type="submit" className={kind === "delete" ? "svc-danger" : "hbg-primary"} disabled={busy}>
            {busy ? "Procesando…" : kind === "delete" ? "Eliminar" : kind === "restore" ? "Recuperar" : "Guardar"}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

export default function Services() {
  const [filter, setFilter] = useState<Filter>("Todos");
  const [query, setQuery] = useState("");
  const [services, setServices] = useState<Service[]>([]);
  const [action, setAction] = useState<Action | null>(null);
  const [message, setMessage] = useState("");
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const trash = filter === "Papelera";

  useEffect(() => {
    let current = true;
    setStatus("loading");
    getServices(trash ? "deleted" : "catalog").then(data => {
      if (current) { setServices(data); setStatus("ready"); }
    }).catch(() => { if (current) setStatus("error"); });
    return () => { current = false; };
  }, [trash, revision]);

  const visible = services.filter(item =>
    (filter !== "Activos" || item.is_active) && (filter !== "Inactivos" || !item.is_active) &&
    normalize(item.name + " " + (item.description ?? "")).includes(normalize(query.trim()))
  );

  return (
    <IonPage className="hbg-page svc">
      <PageHeader />
      <IonContent>
        <main className="hbg-main">
          <header><h1>Servicios</h1>
            {!trash && <button className="hbg-primary" onClick={() => setAction({ kind: "new" })}><Plus size={18}/>Añadir servicio</button>}
          </header>
          <div className="svc-controls">
            <nav aria-label="Filtrar servicios">{filters.map(label =>
              <button key={label} aria-pressed={filter === label} onClick={() => { setFilter(label); setQuery(""); }}>{label}</button>
            )}</nav>
            <label className="hbg-field svc-search"><Search size={18}/><input aria-label="Buscar servicios" type="search" placeholder="Buscar servicios" value={query} onChange={e => setQuery(e.target.value)}/></label>
          </div>
          {status === "loading" ? <p role="status">Cargando servicios…</p> :
            status === "error" ? <div role="alert">No se pudo cargar el catálogo. <button onClick={() => refresh(n => n + 1)}>Reintentar</button></div> :
            !visible.length ? <div className="hbg-card svc-empty"><Flower2 size={32}/><p>{query ? "No hay coincidencias." : trash ? "La papelera está vacía." : filter === "Todos" ? "Añade tu primer servicio." : "No hay servicios en este filtro."}</p></div> :
            <div className="svc-grid">{visible.map(item =>
              <article className="hbg-card" key={item.id}>
                <span className={!trash && item.is_active ? "svc-live" : ""}>{trash ? "Eliminado" : item.is_active ? "Activo" : "Inactivo"}</span>
                <h2>{item.name}</h2>
                {item.description && <p>{item.description}</p>}
                <div className="svc-meta"><strong>{item.default_price === null ? "Sin precio" : Number(item.default_price) === 0 ? "Gratis" : money.format(Number(item.default_price))}</strong>
                  <span><Clock3 size={15}/>{item.default_duration === null ? "Sin duración" : item.default_duration + " min"}</span>
                </div>
                <small>{Number(item.default_deposit) ? "Señal de " + money.format(Number(item.default_deposit)) : "Sin señal"}</small>
                <footer>{trash ?
                  <button onClick={() => setAction({ kind: "restore", item })}><Undo2 size={16}/>Recuperar</button> : <>
                    <button onClick={() => setAction({ kind: "edit", item })}><Pencil size={16}/>Editar</button>
                    <button className="svc-icon" aria-label={"Eliminar " + item.name} onClick={() => setAction({ kind: "delete", item })}><Trash2 size={17}/></button>
                  </>}</footer>
              </article>
            )}</div>}
        </main>
        {action && <Editor action={action} close={() => setAction(null)} done={text => {
          setAction(null); setMessage(text); refresh(n => n + 1);
          if (action.kind === "new") { setFilter("Todos"); setQuery(""); }
        }}/>}
        <IonToast isOpen={!!message} message={message} duration={2300} onDidDismiss={() => setMessage("")}/>
      </IonContent>
    </IonPage>
  );
}
