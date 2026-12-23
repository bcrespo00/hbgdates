import {IonButtons,IonModal,IonTitle,IonToolbar,IonHeader,IonBadge,IonButton,IonCard,IonCardContent,IonCardHeader,IonCardSubtitle,IonCardTitle,
  IonCol,IonContent,IonGrid,IonItem,IonLabel,IonNote,IonPage,IonProgressBar,IonRow,IonSpinner,
  IonText,useIonViewWillEnter} from "@ionic/react";
import {useEffect,useRef,useState} from "react";
import {CalendarContent} from "./CalendarPage";
import {FinanceContent} from "./Finances";
import PageHeader from "../components/PageHeader";
import {apiFetch} from "../services/api";
import {at,clock} from "../models/Calendar";
import {euro,states,type Status} from "../models/Reservation";

type Summary={
  day:string; today:number; finished:number; pending:number; completed:number; customers:number;
  occupancy:{minutes:number;capacity:number;percent:number|null};
  net:number; result:number; materials:{income:number;expense:number};
  upcoming:{id:number;start:string;duration:number|null;status:Status;customer:string;service:string;place:string}[];
  popular:{name:string;total:number}[];
};

const hours=(minutes:number)=>Math.floor(minutes/60)+" h "+minutes%60+" min";

const titles={today:"Citas de hoy",finished:"Completadas hoy",requests:"Solicitudes pendientes",
  finances:"Finanzas",agenda:"Agenda",hours:"Horario semanal"};
type Detail=keyof typeof titles;

export default function Dashboard(){
  const modal=useRef<HTMLIonModalElement>(null);
  const [detail,open]=useState<Detail|null>(null);
  const [revision,reload]=useState(0);
  const [data,setData]=useState<Summary>();
  const [failed,fail]=useState(false);
  const [loading,wait]=useState(true);
  useIonViewWillEnter(()=>reload(n=>n+1));
  useEffect(()=>{
    const controller=new AbortController();
    wait(true);
    fail(false);
    apiFetch<Summary>("/dashboard/summary/",{signal:controller.signal})
      .then(result=>{if(!controller.signal.aborted) setData(result);})
      .catch(()=>{if(!controller.signal.aborted) fail(true);})
      .finally(()=>{if(!controller.signal.aborted) wait(false);});
    return ()=>controller.abort();
  },[revision]);
  return <IonPage>
    <PageHeader title="Resumen"/>
    <IonContent><IonGrid className="hbg-main ion-padding">
      <IonItem lines="none">
        <IonLabel>{data&&at(data.day).toLocaleDateString("es-ES",{dateStyle:"full",timeZone:"UTC"})}</IonLabel>
        {loading?<IonSpinner/>:<IonButton fill="clear" onClick={()=>reload(n=>n+1)}>Actualizar</IonButton>}
      </IonItem>
      {failed&&<IonText color="danger">No se pudo actualizar el resumen. Vuelve a intentarlo.</IonText>}
      {data&&<Overview data={data} open={open}/>}
    </IonGrid></IonContent>
    {detail&&<IonModal ref={modal} isOpen aria-label={titles[detail]} style={{"--width":"min(100%, 1120px)","--height":"min(100%, 92dvh)"}}
      onDidDismiss={e=>{if(e.target===modal.current){open(null);reload(n=>n+1);}}}>
      <IonHeader><IonToolbar color="primary">
        <IonTitle>{titles[detail]}</IonTitle>
        <IonButtons slot="end"><IonButton onClick={()=>modal.current?.dismiss()}>Cerrar</IonButton></IonButtons>
      </IonToolbar></IonHeader>
      {detail==="finances"?<FinanceContent/>:<CalendarContent embedded path={"/calendar/"+detail}/>}
    </IonModal>}
  </IonPage>;
}

function Overview({data,open}:{data:Summary;open:(key:Detail)=>void}){
  const {occupancy}=data;
  const month=at(data.day).toLocaleDateString("es-ES",{month:"long",year:"numeric",timeZone:"UTC"});
  return <>
    <IonRow>
      {([["Citas de hoy",data.today,"today"],["Completadas hoy",data.finished,"finished"],
        ["Solicitudes pendientes",data.pending,"requests"],["Resultado del mes",euro(data.result),"finances"]] as const)
        .map(([label,value,key],i)=><IonCol key={label} size="6" sizeLg="3">
          <IonCard button onClick={()=>open(key)} color={i===0?"primary":undefined}>
            <IonCardHeader><IonCardSubtitle>{label}</IonCardSubtitle><IonCardTitle>{value}</IonCardTitle></IonCardHeader>
          </IonCard>
        </IonCol>)}
    </IonRow>
    <IonRow>
      <IonCol size="12" sizeLg="7"><IonCard>
        <IonCardHeader><IonCardTitle>Próximas citas</IonCardTitle></IonCardHeader>
        {!data.upcoming.length&&<IonCardContent>No hay citas próximas.</IonCardContent>}
        {data.upcoming.map(s=><IonItem key={s.id}>
          <IonLabel className="ion-text-wrap">
            <IonText>{new Date(s.start).toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"short",timeZone:"Europe/Madrid"})}
              {" · "}{clock(s.start)}{s.duration?" – "+clock(s.start,s.duration):""}</IonText>
            <IonNote> · {s.customer} · {s.service}{s.place&&" · "+s.place}</IonNote>
          </IonLabel>
          <IonBadge color={s.status==="CONFIRMED"?"success":"warning"}>{states[s.status]}</IonBadge>
        </IonItem>)}
        <IonButton onClick={()=>open("agenda")} fill="clear">Abrir agenda</IonButton>
      </IonCard></IonCol>
      <IonCol size="12" sizeLg="5"><IonCard>
        <IonCardHeader><IonCardSubtitle>{month}</IonCardSubtitle><IonCardTitle>Ocupación</IonCardTitle></IonCardHeader>
        <IonCardContent>
          {occupancy.percent===null?<IonNote>Sin horario disponible este mes.</IonNote>:<>
            <IonCardTitle>{occupancy.percent.toLocaleString("es-ES")} %</IonCardTitle>
            <IonProgressBar className="ion-margin-vertical" value={occupancy.percent/100}/>
            {hours(occupancy.minutes)} de {hours(occupancy.capacity)}
          </>}
          <IonItem lines="none"><IonLabel className="ion-text-wrap">Incluye desplazamientos y solicitudes pendientes dentro del horario laboral.</IonLabel></IonItem>
          <IonButton fill="clear" onClick={()=>open("hours")}>Horario semanal</IonButton>
        </IonCardContent>
      </IonCard></IonCol>
    </IonRow>
    <IonRow>
      <IonCol size="12" sizeLg="7"><IonCard>
        <IonCardHeader><IonCardSubtitle>{month}</IonCardSubtitle><IonCardTitle>Servicios y clientas</IonCardTitle></IonCardHeader>
        <IonCardContent>{data.completed} citas completadas · {data.customers} clientas distintas</IonCardContent>
        {data.popular.map((s,i)=><IonItem key={i}><IonLabel>{s.name}</IonLabel><IonBadge>{s.total}</IonBadge></IonItem>)}
      </IonCard></IonCol>
      <IonCol size="12" sizeLg="5"><IonCard>
        <IonCardHeader><IonCardSubtitle>{month}</IonCardSubtitle><IonCardTitle>Finanzas</IonCardTitle></IonCardHeader>
        <IonItem><IonLabel>Cobros netos</IonLabel>{euro(data.net)}</IonItem>
        <IonItem><IonLabel>Ingresos de materiales</IonLabel>{euro(data.materials.income)}</IonItem>
        <IonItem><IonLabel>Gastos de materiales</IonLabel>{euro(data.materials.expense)}</IonItem>
        <IonItem color="light"><IonLabel>Resultado</IonLabel>{euro(data.result)}</IonItem>
        <IonButton fill="clear" onClick={()=>open("finances")}>Ver finanzas</IonButton>
      </IonCard></IonCol>
    </IonRow>
  </>;
}
