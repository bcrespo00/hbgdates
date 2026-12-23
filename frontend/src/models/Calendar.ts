export const calendarRoutes:Record<string,string>={
  "/calendar/agenda":"Agenda","/calendar/hours":"Horario semanal",
  "/calendar/exceptions":"Bloqueos y excepciones","/calendar/settings":"Configuración del calendario",
};
export const labels={
  slot_interval:"Intervalo de inicio (min)",travel_before:"Desplazamiento previo (min)",
  travel_after:"Desplazamiento posterior (min)",minimum_notice:"Antelación mínima (h)",
  cancellation_notice:"Cambios y cancelaciones (h)",
};
export type Hours={weekday:number;start_time:string;end_time:string};
export type ExceptionRow={id:number;start_date:string;end_date:string;start_time:string|null;end_time:string|null;kind:string;reason:string};
export type Pending={id:number;note:string;studio:string;before:number;after:number;phone:string;email:string;
  location:Record<string,string>|null;people:{name:string;surname:string;guest:number}[];
  slots:{guest:number;start:string;duration:number;service:string}[]};
export type CalendarData={version:number;settings:Record<keyof typeof labels,number>;hours:Hours[];
  exceptions:ExceptionRow[];requests:Pending[]};
export type Send=(action:string,data:object)=>Promise<boolean>;
const zone = "Europe/Madrid";
export const madrid = (iso:string)=>new Date(iso).toLocaleDateString("sv-SE",{timeZone:zone});
export const clock = (iso:string, shift=0)=>new Date(Date.parse(iso)+shift*60000)
  .toLocaleTimeString("es-ES",{timeZone:zone,hour:"2-digit",minute:"2-digit"});
export const today = ()=>madrid(new Date().toISOString());
export const at = (day:string)=>new Date(day+"T12:00Z");
export const offset = (day:string,n:number)=>new Date(+at(day)+86400000*n).toISOString().slice(0,10);
export const monday = (day:string)=>offset(day,-((at(day).getUTCDay()+6)%7));
export const first = (day:string)=>day.slice(0,7)+"-01";
export const weekdays = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
export type Slots = Record<string,string[]>;
export const field = {fill:"outline",labelPlacement:"stacked",className:"ion-margin-top"} as const;
