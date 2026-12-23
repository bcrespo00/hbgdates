import {IonGrid,IonRow,IonCol,IonAccordion,IonAccordionGroup,IonBadge,IonButton,IonCard,IonCardContent,IonItem,IonLabel,IonList,
  IonNote,IonSelect,IonSelectOption,IonText,useIonAlert} from "@ionic/react";
import {useEffect,useRef,useState} from "react";
import {useBookingEditor} from "./useBookingEditor";
import {CalendarGrid} from "../components/CalendarGrid";
import {at,clock,field,first,madrid,monday,today,type Slots} from "../models/Calendar";
import type {CalendarData,Pending,Send} from "../models/Calendar";
import {newBooking,states,type Reservation} from "../models/Reservation";
import {apiFetch} from "../services/api";

type Client={id:number;name:string;surname:string;phone_number:string};
type Entry={id:number;name:string;start:string;duration:number;before:number;after:number;state:string;color:string;pending:boolean};
function entries(rows:(Reservation&{travel_before:number;travel_after:number})[],pending:Pending[]){
  const result:Entry[]=[];
  for(const row of rows){
    const slots=row.participants.flatMap(g=>g.appointments.filter(s=>s.status!=="CANCELLED").map(s=>({...s,guest:g.customer_name})))
      .sort((a,b)=>Date.parse(a.appointment_date)-Date.parse(b.appointment_date));
    const ends=(i:number)=>Date.parse(slots[i].appointment_date)+(slots[i].estimated_duration??15)*60000;
    slots.forEach((s,i)=>result.push({id:row.id!,start:s.appointment_date,name:s.guest+" · "+s.service_name,
      duration:s.estimated_duration??0,before:i&&ends(i-1)===Date.parse(s.appointment_date)?0:row.travel_before,
      after:slots[i+1]&&ends(i)===Date.parse(slots[i+1].appointment_date)?0:row.travel_after,
      state:states[s.status],pending:false,color:s.status==="CONFIRMED"?"success":s.status==="COMPLETED"?"medium":s.status==="CHANGES_REQUIRED"?"danger":"warning"}));
  }
  for(const r of pending){
    const slots=[...r.slots].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
    slots.forEach((s,i)=>result.push({id:r.id,start:s.start,duration:s.duration,before:i?0:r.before,
      after:i===slots.length-1?r.after:0,state:"Solicitud",pending:true,color:"warning",
      name:r.people.find(p=>p.guest===s.guest)?.name+" · "+s.service}));
  }
  return result.sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
}

export default function Agenda({data,send,busy,revision,embedded=false,requestsOnly=false,daily}:{daily?:"today"|"finished";embedded?:boolean;requestsOnly?:boolean;data:CalendarData;send:Send;busy:boolean;revision:number}){
  const [refresh,reload]=useState(0);
  const [day,choose]=useState(today);
  const [rows,setRows]=useState<Parameters<typeof entries>[0]>([]);
  const booking=useBookingEditor(rows,()=>reload(n=>n+1));
  function create(time?:string){
    const row=newBooking();
    // Without a free slot, suggest 09:00 Madrid time and allow the owner to adjust it.
    const noon=at(day).toISOString();
    const hour=Number(clock(noon).slice(0,2));
    row.participants[0].appointments[0].appointment_date=time??new Date(Date.parse(noon)+(9-hour)*3600000).toISOString();
    booking.open(row);
  }
  const [clients,setClients]=useState<Client[]>([]);
  const [slots,show]=useState<Slots>({});
  const [loading,wait]=useState(true);
  const [error,warn]=useState(false);
  const requestAnchor=useRef<HTMLIonItemElement>(null);
  const [selected,select]=useState("");
  const start=daily?day:monday(first(day));
  useEffect(()=>{
    let active=true;
    warn(false);
    show({});
    if(daily){
      wait(true);
      apiFetch<Parameters<typeof entries>[0]>("/reservations/").then(r=>{if(active)setRows(r);})
        .catch(()=>{if(active) warn(true);}).finally(()=>{if(active)wait(false);});
      return ()=>{active=false;};
    }
    if(requestsOnly){
      apiFetch<Client[]>("/customers/").then(c=>{if(active)setClients(c);}).catch(()=>{if(active) warn(true);});
      return ()=>{active=false;};
    }
    Promise.all([apiFetch<Parameters<typeof entries>[0]>("/reservations/"),apiFetch<Client[]>("/customers/"),
      apiFetch<Slots>("/calendar/agenda/?day="+start+"&days=42")])
      .then(([r,c,s])=>{if(active){setRows(r);setClients(c);show(s);}})
      .catch(()=>{if(active) warn(true);});
    return ()=>{active=false;};
  },[start,revision,refresh,requestsOnly,daily]);
  const list=entries(rows,daily?[]:data.requests);
  if(daily){
    const appointments=list.filter(s=>madrid(s.start)===day&&(daily==="today"||s.state===states.COMPLETED));
    return <>
      {error?<IonText color="danger">No se pudieron cargar las citas.</IonText>:loading?<IonNote>Cargando citas…</IonNote>:
        !appointments.length?<IonItem>Sin citas para esta selección.</IonItem>:appointments.map((s,i)=>
          <IonItem button key={i} disabled={booking.busy} onClick={()=>{
            const row=rows.find(r=>r.id===s.id);
            if(row) booking.open(row);
          }}>
            <IonLabel className="ion-text-wrap">{clock(s.start)}{s.duration?" – "+clock(s.start,s.duration):""} · {s.name}
              <IonNote> · Reserva #{s.id}</IonNote></IonLabel>
            <IonBadge color={s.color}>{s.state}</IonBadge>
          </IonItem>)}
      {booking.error&&!booking.draft&&<IonText color="danger">{booking.error}</IonText>}
      {booking.editor}
    </>;
  }
  const onDay=(d:string)=>list.filter(s=>madrid(s.start)===d);
  function open(id:number){select(String(id));requestAnchor.current?.scrollIntoView();}
  return <>
    {!requestsOnly&&<IonItem lines="none"><IonButton fill="clear" onClick={()=>choose(today())}>Hoy</IonButton>
      {!embedded&&<IonButton fill="clear" href="/reservar" target="_blank">Ver calendario público</IonButton>}</IonItem>}
    {error&&<IonText color="danger">Error al consultar la agenda. Vuelve a abrirla.</IonText>}
    {booking.error&&!booking.draft&&<IonText color="danger">{booking.error}</IonText>}
    {!requestsOnly&&<IonRow>
    <IonCol size="12" sizeLg="7">
    <IonGrid className="agenda-sheet ion-no-padding">
    <CalendarGrid day={day} choose={choose} count={d=>onDay(d).length}/>
    </IonGrid>
    <IonNote>La insignia indica el número de citas.</IonNote>
    </IonCol>
    <IonCol size="12" sizeLg="5">
    <IonList>
      <IonCard>
        <IonItem color="light"><IonLabel className="ion-text-wrap">{at(day).toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"long",timeZone:"UTC"})} · {onDay(day).length} citas</IonLabel></IonItem>
        <IonButton fill="clear" disabled={booking.busy} onClick={()=>create(slots[day]?.[0])}>Nueva reserva</IonButton>
        {onDay(day).map((s,i)=><IonItem button key={i} disabled={booking.busy} onClick={()=>{
          if(s.pending) return open(s.id);
          const row=rows.find(r=>r.id===s.id);
          if(row) booking.open(row);
        }}>
          <IonLabel className="ion-text-wrap">{clock(s.start)} – {s.duration?clock(s.start,s.duration):"Fin pendiente"} · {s.name}
            {!!(s.before||s.after)&&<IonNote> · Desplazamiento {s.before} min antes y {s.after} min después</IonNote>}
          </IonLabel><IonBadge color={s.color}>{s.state}</IonBadge>
        </IonItem>)}
        <IonCardContent>
          <IonNote>Inicios con al menos 15 min libres. Se comprobará la duración al guardar.</IonNote>
          <IonList>{slots[day]?.map(t=><IonButton key={t} fill="outline"
            disabled={booking.busy} onClick={()=>create(t)}>{clock(t)}</IonButton>)}</IonList>
          {slots[day]?.length===0&&<IonNote>Sin tramos libres.</IonNote>}
        </IonCardContent>
      </IonCard>
    </IonList>
    </IonCol>
    </IonRow>}
    {booking.editor}
    <IonItem ref={requestAnchor}><IonLabel>Solicitudes pendientes · {data.requests.length}</IonLabel></IonItem>
    <IonAccordionGroup value={selected} onIonChange={e=>{if(e.target.tagName==="ION-ACCORDION-GROUP")select(e.detail.value);}}>
      {data.requests.map(r=><Review key={r.id} row={r} clients={clients} send={send} busy={busy}/>)}
    </IonAccordionGroup>
  </>;
}

function Review({row,clients,send,busy}:{row:Pending;clients:Client[];send:Send;busy:boolean}){
  const [ids,set]=useState<number[]>(row.people.map(()=>-1));
  const [alert]=useIonAlert();
  const start=row.slots.map(s=>s.start).sort()[0];
  return <IonAccordion value={String(row.id)}>
    <IonItem slot="header"><IonLabel className="ion-text-wrap">{madrid(start)} · {clock(start)} · {row.people[0].name} {row.people[0].surname}</IonLabel></IonItem>
    <IonCardContent slot="content">
      <IonItem><IonLabel className="ion-text-wrap">{row.phone} · {row.email} · {row.location?Object.values(row.location).join(", "):row.studio} · {row.note}</IonLabel></IonItem>
      {row.location&&<IonNote>Revisa el coste de desplazamiento en la reserva después de confirmarla.</IonNote>}
      {row.people.map((p,i)=><IonSelect {...field} interface="popover" key={p.guest} value={ids[i]}
        label={p.name+" "+p.surname+" · "+row.slots.filter(s=>s.guest===p.guest).map(s=>s.service).join(", ")}
        onIonChange={e=>set(ids.map((v,j)=>i===j?e.detail.value:v))}>
        <IonSelectOption value={-1} disabled>Elegir ficha</IonSelectOption>
        <IonSelectOption value={0}>Crear nueva ficha</IonSelectOption>
        {clients.map(c=><IonSelectOption key={c.id} value={c.id}>{c.name} {c.surname} {c.phone_number}</IonSelectOption>)}
      </IonSelect>)}
      <IonButton disabled={busy||ids.includes(-1)} onClick={()=>send("accept",{id:row.id,customers:ids})}>Confirmar reserva</IonButton>
      <IonButton color="danger" fill="clear" disabled={busy} onClick={()=>alert({header:"¿Rechazar y liberar el horario?",
        buttons:["Cancelar",{text:"Liberar",handler:()=>{send("reject",{id:row.id});}}]})}>Rechazar y liberar</IonButton>
    </IonCardContent>
  </IonAccordion>;
}
