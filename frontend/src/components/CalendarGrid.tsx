import {IonButton,IonRow,IonCol,IonItem,IonLabel,IonNote,IonBadge} from "@ionic/react";
import "./CalendarGrid.css";

import {at,first,offset,monday,today,weekdays} from "../models/Calendar";
export function CalendarGrid({day,choose,min,disabled=false,available,count}:{
  day:string; choose:(d:string)=>void; min?:string; disabled?:boolean;
  available?:(d:string)=>boolean; count?:(d:string)=>number;
}){
  const current=today();
  const month = first(day);
  const start = monday(month);
  const move = (n:number)=>n<0?first(offset(month,-1)):first(offset(month,32));
  const previous = move(-1);
  const label = at(day).toLocaleDateString("es-ES",{month:"long",year:"numeric",timeZone:"UTC"});
  return <>
    <IonItem lines="none">
      <IonButton aria-label="Anterior" fill="clear" disabled={disabled || (!!min && month<=first(min))} onClick={()=>choose(previous)}>‹</IonButton>
      <IonLabel className="ion-text-center">{label}</IonLabel>
      <IonButton disabled={disabled} aria-label="Siguiente" fill="clear" onClick={()=>choose(move(1))}>›</IonButton>
    </IonItem>

      <IonRow className="calendar-weekdays">{weekdays.map(w=><IonCol key={w} className="ion-text-center"><IonNote>{w.slice(0,2)}</IonNote></IonCol>)}</IonRow>
      {Array.from({length:6},(_,w)=>offset(start,w*7)).filter(d=>d<month||first(d)===month).map(week=>
        <IonRow key={week}>{weekdays.map((_,i)=>{
          const d=offset(week,i);
          const total=count?.(d)??0;
          return <IonCol key={d} className="calendar-cell ion-no-padding ion-text-center">
            {first(d)===month&&<IonButton className="calendar-day" size="small" fill={day===d?"solid":"clear"}
              disabled={disabled||!!(available&&!available(d))} aria-pressed={day===d}
              aria-current={current===d?"date":undefined} aria-label={count?d+" · "+total+" citas":d}
              onClick={()=>choose(d)}>{Number(d.slice(-2))}</IonButton>}
            {first(d)===month&&total>0&&<IonBadge aria-hidden="true">{total}</IonBadge>}
          </IonCol>;
        })}</IonRow>)}

    <IonNote>Hora peninsular española</IonNote>
  </>;
}
