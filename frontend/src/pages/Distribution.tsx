import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonInput, IonItem,
  IonLabel, IonList, IonNote, IonSelect, IonSelectOption, IonSpinner, IonText, IonTextarea } from "@ionic/react";
import { useEffect, useRef, useState } from "react";
import Editor from "../components/Editor";
import { euro } from "../models/Reservation";
import { ApiError, apiFetch } from "../services/api";

const destinations = {PERSONAL:"Cuenta personal", HOME:"Hogar", FUND:"Reservar para gastos", RELEASE:"Liberar fondo"};
type Destination = keyof typeof destinations;
type Funds = {
  available:number; personal:number; home:number; fund:number; business:number; result:number;
  page:number; pages:number;
  history:{id:number; destination:Destination; created_at:string; amount:string; note:string}[];
};
const url = "/dashboard/finances/distributions/";

export default function Distribution() {
  const [data, show] = useState<Funds>();
  const [page, go] = useState(1);
  const [revision, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [editing, edit] = useState(false);
  const [destination, choose] = useState<Destination>("PERSONAL");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [busy, saving] = useState(false);
  const [error, warn] = useState("");
  const key = useRef("");
  useEffect(()=>{
    const controller = new AbortController();
    fail(false);
    show(undefined);
    apiFetch<Funds>(url+"?page="+page,{signal:controller.signal})
      .then(d=>{if(!controller.signal.aborted) show(d);})
      .catch(()=>{if(!controller.signal.aborted) fail(true);});
    return ()=>controller.abort();
  },[page,revision]);

  if(failed) return <IonButton onClick={()=>refresh(n=>n+1)}>Error al cargar · Reintentar</IonButton>;
  if(!data) return <IonSpinner/>;
  const limit = Math.max(0,destination==="RELEASE"?data.fund:data.available);
  async function submit(){
    const value = amount.trim().replace(",",".");
    if(busy) return;
    if(!/^\d{1,8}(\.\d{1,2})?$/.test(value) || Number(value)<=0 || Number(value)>limit)
      return warn("Introduce un importe positivo dentro del saldo disponible, con hasta dos decimales.");
    saving(true);
    warn("");
    try {
      key.current ||= crypto.randomUUID();
      await apiFetch(url,{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({request_id:key.current,destination,amount:value,note})});
      edit(false);
      go(1);
      refresh(n=>n+1);
    } catch(e) {
      warn(e instanceof ApiError && e.status===400 ? Object.values(e.details).flat().join(" ") :
        "No se pudo confirmar. Reintenta con los mismos datos o revisa el historial.");
    } finally { saving(false); }
  }
  return <>
    <IonCard>
      <IonCardHeader><IonCardTitle>Disponible para repartir · {euro(data.available)}</IonCardTitle></IonCardHeader>
      <IonCardContent>Acumulado de todas las fechas. Las retiradas personales y del hogar reducen el saldo del negocio sin alterar el resultado.</IonCardContent>
      <IonItem><IonLabel>Resultado con materiales</IonLabel>{euro(data.result)}</IonItem>
      <IonItem><IonLabel>Cuenta personal</IonLabel>{euro(data.personal)}</IonItem>
      <IonItem><IonLabel>Hogar</IonLabel>{euro(data.home)}</IonItem>
      <IonItem color="light"><IonLabel>Saldo del negocio</IonLabel>{euro(data.business)}</IonItem>
      <IonItem><IonLabel>Del cual, reservado para gastos</IonLabel>{euro(data.fund)}</IonItem>
      <IonCardContent>
        <IonNote>Para usar el fondo, libera el importe y registra el gasto en Materiales. El registro es manual y no mueve dinero entre bancos.</IonNote>
        <IonButton expand="block" disabled={data.available<=0 && data.fund<=0} onClick={()=>{
          key.current="";setAmount("");setNote("");warn("");choose(data.available>0?"PERSONAL":"RELEASE");edit(true);
        }}>Registrar reparto</IonButton>
      </IonCardContent>
    </IonCard>
    <IonCard>
      <IonCardHeader><IonCardTitle>Historial de reparto</IonCardTitle></IonCardHeader>
      {!data.history.length && <IonCardContent>Aún no hay repartos.</IonCardContent>}
      <IonList>{data.history.map(r=><IonItem key={r.id}>
        <IonLabel className="ion-text-wrap">{destinations[r.destination]} · {new Date(r.created_at).toLocaleString("es-ES")}
          <IonNote> {r.note}</IonNote></IonLabel><IonText slot="end">{euro(Number(r.amount))}</IonText>
      </IonItem>)}</IonList>
      {data.pages>1 && <IonItem>
        <IonButton disabled={data.page===1} onClick={()=>go(data.page-1)}>Anterior</IonButton>
        <IonLabel>{data.page} / {data.pages}</IonLabel>
        <IonButton disabled={data.page===data.pages} onClick={()=>go(data.page+1)}>Siguiente</IonButton>
      </IonItem>}
    </IonCard>
    {editing && <Editor title="Registrar reparto" close={()=>edit(false)} submit={submit} busy={busy} error={error} confirm="Guardar reparto">
      <IonSelect label="Destino" interface="popover" value={destination} onIonChange={e=>choose(e.detail.value)}>
        {Object.entries(destinations).map(([id,label])=><IonSelectOption key={id} value={id}>{label}</IonSelectOption>)}
      </IonSelect>
      <IonNote>Disponible · {euro(limit)}</IonNote>
      <IonInput label="Importe (€)" labelPlacement="stacked" inputmode="decimal" value={amount} onIonInput={e=>setAmount(e.detail.value??"")}/>
      <IonTextarea label="Observaciones" labelPlacement="stacked" maxlength={500} value={note} onIonInput={e=>setNote(e.detail.value??"")}/>
    </Editor>}
  </>;
}
