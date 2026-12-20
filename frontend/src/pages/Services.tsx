import { IonText } from "@ionic/react";
import { useEffect, useState } from "react";
import Catalog, { normalize, useCatalog } from "../components/Catalog";
import EditorModal, { useFields } from "../components/Editor";
import type { Service } from "../models/Service";
import { ApiError } from "../services/api";
import { deleteService, getServices, restoreService, saveService } from "../services/serviceServices";


const filters = ["Todos", "Activos", "Inactivos", "Papelera"] as const;
type Filter = typeof filters[number];
type Action = { kind: "new"; item?: undefined } |
  { kind: "edit" | "delete" | "restore"; item: Service };
const titles = { new: "Nuevo servicio", edit: "Editar servicio", delete: "Eliminar servicio", restore: "Recuperar servicio" };
const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

function Editor({ action, close, done }: {
  action: Action;
  close: () => void;
  done: (message: string) => void;
}) {
  const { item, kind } = action;
  const { field, check, values } = useFields();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (busy) return;
    const field = (key: string) => String(values[key] ?? "").trim();
    const name = field("name") || (values.name === undefined ? item?.name ?? "" : "");
    if (kind !== "delete" && !name) return setError("Indica el nombre del servicio.");
    const price = String(values.price ?? item?.default_price ?? "").trim().replace(",", ".");
    const deposit = String(values.deposit ?? item?.default_deposit ?? "").trim().replace(",", ".") || "0";
    const duration = String(values.duration ?? item?.default_duration ?? "");
    if (kind === "new" || kind === "edit") {
      if ([price, deposit].some(v => v && !/^\d{1,8}(\.\d{1,2})?$/.test(v)))
        return setError("Revisa el precio y la señal. Usa hasta dos decimales.");
      if (price && Number(deposit) > Number(price)) return setError("La señal supera el precio.");
      if (duration && (!/^\d+$/.test(duration) || Number(duration) % 15))
        return setError("La duración debe ir en intervalos de 15 minutos.");
    }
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
          name, description: String(values.description ?? item?.description ?? "").trim() || null,
          default_price: price || null, default_deposit: deposit,
          default_duration: duration ? Number(duration) : null,
          is_active: Boolean(values.active ?? item?.is_active ?? true),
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
    <EditorModal title={titles[kind]} busy={busy} error={error} close={close} submit={submit}
      danger={kind === "delete"} confirm={kind === "delete" ? "Eliminar" : kind === "restore" ? "Recuperar" : "Guardar"}>
      {kind === "delete" ? <IonText>«{item.name}» pasará a la papelera. Las citas existentes se conservarán.</IonText> : <>
        {field("name", "Nombre del servicio", item?.name, { required: true, max: 100 })}
        {kind !== "restore" && <>
          {field("description", "Descripción", item?.description, { multiline: true })}
          {field("price", "Precio (€)", item?.default_price, { decimal: true })}
          {field("deposit", "Señal (€)", item?.default_deposit, { decimal: true })}
          {field("duration", "Duración (minutos)", item?.default_duration, { type: "number" })}
          {check("active", "Disponible para nuevas citas", item?.is_active ?? true)}
        </>}
      </>}
    </EditorModal>
  );
}

export default function Services() {
  const { controls, action, setAction, done, revision, setStatus } = useCatalog<Filter, Action>(filters[0]);
  const { filter, query } = controls;
  const [services, setServices] = useState<Service[]>([]);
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

  return <Catalog {...controls} title="Servicios" add="Añadir servicio" filters={filters}
    items={visible} archived={trash} empty={query ? "No hay coincidencias." : trash ? "La papelera está vacía." : filter === "Todos" ? "Añade tu primer servicio." : "No hay servicios en este filtro."}
    create={() => setAction({ kind: "new" })} edit={item => setAction({ kind: "edit", item })}
    archive={item => setAction({ kind: "delete", item })} restore={item => setAction({ kind: "restore", item })}
    remove name={item => item.name} badge={item => trash ? "Eliminado" : item.is_active ? "Activo" : "Inactivo"}
    details={item => <>
      {item.description && <IonText>{item.description}</IonText>}
      <IonText color="primary">{item.default_price === null ? "Sin precio" : Number(item.default_price) === 0 ? "Gratis" : money.format(Number(item.default_price))}</IonText>
      <IonText>{item.default_duration === null ? "Sin duración" : item.default_duration + " min"}</IonText>
      <IonText>{Number(item.default_deposit) ? "Señal de " + money.format(Number(item.default_deposit)) : "Sin señal"}</IonText>
    </>}>
    {action && <Editor action={action} close={() => setAction(null)} done={text => {
      done(text);
      if (action.kind === "new") { controls.select(filters[0]); }
    }}/>}
  </Catalog>;
}
