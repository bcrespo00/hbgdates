import {IonButton,IonCard,IonCardContent,IonCheckbox,IonCol,IonContent,IonGrid,IonInput,IonItem,IonLabel,
  IonNote,IonPage,IonRow,IonSelect,IonSelectOption,IonSpinner,IonToast,useIonViewWillEnter,useIonAlert} from "@ionic/react";
import {useEffect,useState} from "react";
import PageHeader from "../components/PageHeader";
import {field,today,weekdays} from "../models/Calendar";
import {calendarRoutes,labels,type CalendarData,type Send} from "../models/Calendar";
import {apiFetch,ApiError} from "../services/api";
import Agenda from "./Agenda";

function message(value:unknown):string{
  return value&&typeof value==="object"?Object.values(value).map(message).join(" "):String(value);
}
export default function CalendarPage({path}:{path:string}){
  return <IonPage><PageHeader title={calendarRoutes[path]}/><CalendarContent path={path}/></IonPage>;
}

export function CalendarContent({path,embedded=false}:{path:string;embedded?:boolean}){
  const [data,set]=useState<CalendarData>();
  const [busy,wait]=useState(false);
  const [notice,notify]=useState("");
  const [revision,reload]=useState(0);
  const [alert]=useIonAlert();
  useIonViewWillEnter(()=>reload(n=>n+1));
  useEffect(()=>{
    const controller=new AbortController();
    apiFetch<CalendarData>("/calendar/",{signal:controller.signal})
      .then(d=>{if(!controller.signal.aborted)set(d);})
      .catch(()=>{if(!controller.signal.aborted) notify("No se pudo cargar el calendario.");});
    return ()=>controller.abort();
  },[revision]);
  const send:Send=async(action,values)=>{
    if(busy) return false;
    wait(true);
    try{
      const updated=await apiFetch<CalendarData>("/calendar/",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action,version:data?.version,...values})});
      if(action==="accept"||action==="reject") reload(n=>n+1);
      else set(updated);
      notify(action==="accept"?"Reserva confirmada.":action==="reject"?"Horario liberado.":"Cambios guardados.");
      return true;
    }catch(e){
      if(e instanceof ApiError&&e.status===409&&action==="accept"){
        alert({header:"Revisar disponibilidad",message:message(e.details),buttons:["Cancelar",
          {text:"Confirmar igualmente",handler:()=>{send(action,{...values,override:true});}}]});
      }else notify(e instanceof ApiError&&e.status<500?message(e.details):"No se pudo guardar.");
      return false;
    }finally{wait(false);}
  };
  return <IonContent>
    <IonGrid className="hbg-main ion-padding">
      {!data?<IonButton fill="clear" onClick={()=>reload(n=>n+1)}>Cargar calendario</IonButton>:
        ["/calendar/agenda","/calendar/requests","/calendar/today","/calendar/finished"].includes(path)?<Agenda embedded={embedded} requestsOnly={path.endsWith("requests")} daily={path.endsWith("today")?"today":path.endsWith("finished")?"finished":undefined} data={data} send={send} busy={busy} revision={revision}/>:
          <Schedule key={path+data.version} path={path} data={data} busy={busy} send={send}/>}
      {busy&&<IonSpinner/>}
    </IonGrid>
    <IonToast isOpen={!!notice} message={notice} duration={4500} onDidDismiss={()=>notify("")}/>
  </IonContent>;
}

function Schedule({path,data,busy,send}:{path:string;data:CalendarData;busy:boolean;send:Send}){
  const [hours,change]=useState(data.hours);
  const [settings,adjust]=useState(data.settings);
  const [full,all]=useState(true);
  const [row,edit]=useState({start_date:today(),end_date:today(),start_time:"09:00",end_time:"14:00",kind:"BLOCK",reason:""});
  const [alert]=useIonAlert();
  if(path.endsWith("hours")) return <>
    <IonNote>Hora peninsular española. Sin tramos, el día queda cerrado. Usa múltiplos de 15 minutos.</IonNote>
    {weekdays.map((name,d)=><IonCard key={d}>
      <IonItem lines="none"><IonLabel>{name} {!hours.some(h=>h.weekday===d)&&" · Cerrado"}</IonLabel>
        <IonButton disabled={busy} onClick={()=>change([...hours,{weekday:d,start_time:"09:00",end_time:"14:00"}])}>Añadir tramo</IonButton>
      </IonItem>
      {hours.map((h,i)=>h.weekday===d&&<IonRow key={i} className="ion-align-items-center">
        {(["start_time","end_time"] as const).map((key,j)=><IonCol key={key}>
          <IonInput labelPlacement="stacked" label={j?"Hasta":"Desde"} type="time" value={h[key]}
            onIonChange={e=>change(old=>old.map((r,n)=>i===n?{...r,[key]:e.detail.value}:r))}/>
        </IonCol>)}
        <IonCol size="auto"><IonButton fill="clear" color="danger" onClick={()=>change(hours.filter((_,n)=>n!==i))}>Quitar</IonButton></IonCol>
      </IonRow>)}
    </IonCard>)}
    <IonButton disabled={busy} onClick={()=>send("hours",{hours})}>Guardar semana</IonButton>
  </>;
  if(path.endsWith("settings")) return <>
    <IonNote>Los cambios en los desplazamientos se aplican a nuevas reservas fuera del estudio. Los tiempos se indican en minutos o en horas.</IonNote>
    {(Object.keys(labels) as (keyof typeof labels)[]).map(k=>k==="slot_interval"?
      <IonSelect {...field} interface="popover" key={k} label={labels[k]} value={settings[k]}
        onIonChange={e=>adjust({...settings,[k]:e.detail.value})}>
        {[15,30,45,60].map(n=><IonSelectOption key={n} value={n}>{n}</IonSelectOption>)}
      </IonSelect>:<IonInput key={k} {...field} label={labels[k]} type="number" min={0} value={settings[k]}
        onIonInput={e=>adjust({...settings,[k]:Number(e.detail.value)})}/>)}
    <IonButton disabled={busy} onClick={()=>send("settings",{settings})}>Guardar configuración</IonButton>
  </>;
  return <>
    <IonCard><IonCardContent>
      <IonNote>El tramo se aplica cada día del intervalo. Los bloqueos tienen prioridad. Las citas existentes se mantienen.</IonNote>
      <IonSelect {...field} interface="popover" label="Tipo" value={row.kind} onIonChange={e=>edit({...row,kind:e.detail.value})}>
        <IonSelectOption value="BLOCK">Bloqueo</IonSelectOption><IonSelectOption value="OPEN">Apertura extraordinaria</IonSelectOption>
      </IonSelect>
      <IonRow>{(["start_date","end_date"] as const).map((k,i)=><IonCol key={k}>
        <IonInput {...field} type="date" label={i?"Hasta":"Desde"} value={row[k]} onIonChange={e=>{
          const v=e.detail.value??"";
          edit(old=>({...old,[k]:v,...(!i&&old.end_date<v?{end_date:v}:{})}));
        }}/>
      </IonCol>)}</IonRow>
      <IonCheckbox checked={full} onIonChange={e=>all(e.detail.checked)}>Día completo</IonCheckbox>
      {!full&&<IonRow>{(["start_time","end_time"] as const).map((k,i)=><IonCol key={k}>
        <IonInput {...field} type="time" label={i?"Fin":"Inicio"} value={row[k]} onIonChange={e=>edit(old=>({...old,[k]:e.detail.value}))}/>
      </IonCol>)}</IonRow>}
      <IonInput {...field} label="Motivo interno" maxlength={200} value={row.reason} onIonInput={e=>edit({...row,reason:e.detail.value??""})}/>
      <IonButton disabled={busy} onClick={()=>send("exception",{exception:full?{...row,start_time:null,end_time:null}:row})}>Añadir excepción</IonButton>
    </IonCardContent></IonCard>
    {data.exceptions.map(e=><IonItem key={e.id}>
      <IonLabel className="ion-text-wrap">{e.kind==="OPEN"?"Apertura":"Bloqueo"} · {e.start_date} – {e.end_date} ·
        {e.start_time?e.start_time+" – "+e.end_time:" Día completo"} · {e.reason}</IonLabel>
      <IonButton color="danger" fill="clear" disabled={busy} onClick={()=>alert({header:"¿Quitar excepción?",buttons:["Cancelar",
        {text:"Quitar",handler:()=>{send("remove",{id:e.id});}}]})}>Quitar</IonButton>
    </IonItem>)}
  </>;
}
