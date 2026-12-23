import {IonButton,IonCard,IonCardContent,IonCardHeader,IonCardTitle,IonContent,IonGrid,IonHeader,IonInput,
  IonNote,IonPage,IonSelect,IonSelectOption,IonSpinner,IonText,IonTextarea,IonTitle,IonToolbar,IonToast} from "@ionic/react";
import {useEffect,useState} from "react";
import {CalendarGrid} from "../components/CalendarGrid";
import {clock,field,first,today,type Slots} from "../models/Calendar";
import {euro} from "../models/Reservation";
import {ApiError,apiFetch} from "../services/api";

type Catalog = {services:{id:number;name:string;duration:number;price:number|null}[];
  studios:{id:number;name:string;city:string}[];minimum:number;notice:number};
const person = ()=>({name:"",surname:"",services:[] as number[]});
const address = {address:"Dirección",city:"Localidad",province:"Provincia",postal_code:"Código postal"};
const post = (body:unknown)=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
const url="/public/availability/";

export default function PublicBooking(){
  const [catalog,setCatalog]=useState<Catalog>();
  const [people,setPeople]=useState([person()]);
  const [place,setPlace]=useState<number>();
  const [day,setDay]=useState(today);
  const [start,pick]=useState("");
  const [slots,show]=useState<Slots>();
  const [error,warn]=useState("");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState("");
  const [note,setNote]=useState("");
  const [location,locate]=useState({address:"",city:"",province:"",postal_code:""});
  const [busy,save]=useState(false);
  const [done,finish]=useState(false);
  const [conflict,setConflict]=useState(false);
  const [revision,retry]=useState(0);
  const outside=place===0;
  const services=people.map(p=>p.services);
  const hasServices=services.every(s=>s.length>0);
  const ready=place!==undefined&&hasServices;
  const query=ready?JSON.stringify({services,outside,day:first(day)}):"";
  const selected=services.flat().map(id=>catalog?.services.find(s=>s.id===id));
  const duration=selected.reduce((sum,s)=>sum+(s?.duration??0),0);
  const choices=slots?.[day]??[];
  const valid=ready&&choices.includes(start);
  const locked=!valid||busy;
  const complete=people.every(p=>p.name.trim()&&p.surname.trim())&&email.trim()&&phone.trim()&&
    (!outside||Object.values(location).every(v=>v.trim()));
  useEffect(()=>{
    apiFetch<Catalog>(url).then(setCatalog).catch(()=>warn("No se pudieron cargar los servicios."));
  },[]);
  useEffect(()=>{
    show(undefined);pick("");warn("");
    if(!query) return;
    const controller=new AbortController();
    apiFetch<Slots>(url,{...post(JSON.parse(query)),signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted) show(data);})
      .catch(()=>{if(!controller.signal.aborted) warn("No se pudo consultar la disponibilidad.");});
    return ()=>controller.abort();
  },[query,revision]);
  function update(i:number,patch:Partial<ReturnType<typeof person>>){
    setPeople(people.map((p,j)=>i===j?{...p,...patch}:p));
  }
  async function submit(){
    if(locked||!complete) return;
    save(true);warn("");
    try{
      await apiFetch("/public/requests/",post({day,start,outside,services,people,phone,email,note,
        ...(outside?{location}:{studio:place})}));
      finish(true);
    }catch(e){
      if(e instanceof ApiError&&e.status===409){pick("");retry(n=>n+1);setConflict(true);}
      else warn(e instanceof ApiError&&e.status===429?"Demasiadas solicitudes. Inténtalo más tarde.":"Revisa el teléfono, correo y demás datos. No se pudo confirmar el envío.");
    }finally{save(false);}
  }
  function choose(d:string){setDay(d);pick("");warn("");}
  return <IonPage>
    <IonHeader><IonToolbar color="primary"><IonTitle>Reservar cita</IonTitle></IonToolbar></IonHeader>
    <IonContent><IonGrid className="ion-padding" style={{maxWidth:720}}>
      {done?<IonCard><IonCardHeader><IonCardTitle>Solicitud recibida</IonCardTitle></IonCardHeader>
        <IonCardContent>{day} · {clock(start)} – {clock(start,duration)}. Pendiente de confirmación por la maquilladora.
          Para cambios o cancelaciones contacta directamente con ella con al menos {catalog?.notice} h de antelación.</IonCardContent>
        <IonButton fill="clear" href="/reservar">Nueva solicitud</IonButton></IonCard>:
      !catalog?error||<IonSpinner/>:<>
        <IonCard><IonCardHeader><IonCardTitle>1 · Servicios y personas</IonCardTitle></IonCardHeader>
          <IonCardContent>
            {!catalog.services.length&&<IonNote>No hay servicios disponibles para reservar.</IonNote>}
            {people.map((p,i)=><IonSelect key={i} disabled={busy} {...field} interface="popover" multiple
              label={i?"Persona "+(i+1):"Tus servicios"} value={p.services} onIonChange={e=>update(i,{services:e.detail.value})}>
              {catalog.services.map(s=><IonSelectOption key={s.id} value={s.id}>{s.name} · {s.duration} min · {euro(s.price)}</IonSelectOption>)}
            </IonSelect>)}
            <IonButton fill="clear" disabled={busy||people.length>=30} onClick={()=>setPeople([...people,person()])}>Añadir persona</IonButton>
            <IonButton disabled={busy||people.length===1} fill="clear" color="medium" onClick={()=>setPeople(people.slice(0,-1))}>Quitar última</IonButton>
            <IonSelect disabled={!hasServices||busy} {...field} interface="popover" label="Lugar" value={place} onIonChange={e=>setPlace(e.detail.value)}>
              {catalog.studios.map(s=><IonSelectOption key={s.id} value={s.id}>{s.name} · {s.city}</IonSelectOption>)}
              <IonSelectOption value={0}>Fuera del estudio</IonSelectOption>
            </IonSelect>
          </IonCardContent>
        </IonCard>
        <IonCard><IonCardHeader><IonCardTitle>2 · Fecha y hora</IonCardTitle></IonCardHeader>
          <IonCardContent>
            <IonNote>{ready?`${duration} min · Reserva con al menos ${catalog.minimum} h de antelación. Los días resaltados tienen huecos.`:
              "Selecciona los servicios de cada persona y el lugar para consultar el calendario."}</IonNote>
            <CalendarGrid disabled={!ready||busy} day={day} min={today()} choose={choose} available={d=>!!slots?.[d]?.length}/>
            {!ready?<IonNote>Horarios pendientes de selección de servicios y lugar.</IonNote>:!slots&&!error?<IonSpinner/>:choices.length?choices.map(t=><IonButton key={t} disabled={busy} fill={t===start?"solid":"outline"}
              onClick={()=>pick(t)}>{clock(t)} – {clock(t,duration)}</IonButton>):<IonNote>Sin huecos para este día.</IonNote>}
            {ready&&!slots&&error&&<IonButton onClick={()=>retry(n=>n+1)}>Reintentar</IonButton>}
          </IonCardContent>
        </IonCard>
        <IonCard><IonCardHeader><IonCardTitle>3 · Datos y solicitud</IonCardTitle></IonCardHeader>
          <IonCardContent>
            {!valid&&<IonNote>Elige un día y un horario para completar tus datos.</IonNote>}
            {people.map((p,i)=><IonGrid className="ion-no-padding" key={i}>
              <IonInput disabled={locked} {...field} label={i?"Nombre · Persona "+(i+1):"Tu nombre"} maxlength={100} value={p.name} onIonInput={e=>update(i,{name:e.detail.value??""})}/>
              <IonInput disabled={locked} {...field} label="Apellidos" maxlength={100} value={p.surname} onIonInput={e=>update(i,{surname:e.detail.value??""})}/>
            </IonGrid>)}
            <IonInput disabled={locked} {...field} label="Teléfono" type="tel" maxlength={19} value={phone} onIonInput={e=>setPhone(e.detail.value??"")}/>
            <IonInput disabled={locked} {...field} label="Correo electrónico" type="email" value={email} onIonInput={e=>setEmail(e.detail.value??"")}/>
            <IonNote>Dirección · Solo para servicios fuera del estudio</IonNote>
            {Object.entries(address).map(([k,label])=><IonInput disabled={locked||!outside} {...field} key={k} label={label}
              value={location[k as keyof typeof address]} onIonInput={e=>locate({...location,[k]:e.detail.value??""})}/>)}
            <IonTextarea disabled={locked} {...field} label="Observaciones opcionales" maxlength={1000} value={note} onIonInput={e=>setNote(e.detail.value??"")}/>
            <IonNote>{valid&&<>{selected.map(s=>s?.name).join(" · ")} · {day} · {clock(start)} – {clock(start,duration)}. </>}
              {outside&&" Desplazamiento pendiente de valoración."} La maquilladora confirmará tu solicitud.
              Para modificar o cancelar, contacta con ella con al menos {catalog.notice} h de antelación. La señal no se devuelve automáticamente.</IonNote>
            <IonButton expand="block" disabled={locked||!complete} onClick={submit}>Solicitar reserva</IonButton>
          </IonCardContent>
        </IonCard>
        {error&&<IonText color="danger" role="alert">{error}</IonText>}
      </>}
    </IonGrid></IonContent>
    <IonToast isOpen={conflict} duration={4500} onDidDismiss={()=>setConflict(false)}
      message="Este horario ya no está disponible. Elige otro."/>
  </IonPage>;
}
