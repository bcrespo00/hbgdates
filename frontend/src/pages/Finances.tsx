import {
  IonAccordion, IonAccordionGroup, IonButton, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle,
  IonCardTitle, IonCol, IonContent, IonDatetime, IonGrid, IonItem, IonLabel, IonList, IonNote, IonPage,
  IonProgressBar, IonRow, IonSearchbar, IonSegment, IonSegmentButton, IonSelect, IonSelectOption,
  IonSpinner, IonText, IonToast, useIonViewWillEnter,
} from "@ionic/react";
import { useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import { normalize } from "../components/useCatalog";
import { euro, local, type PaymentSummary, type Reservation } from "../models/Reservation";
import { apiFetch } from "../services/api";
import Payments, { PaymentBadge } from "./Payments";
import MaterialEditor from "./MaterialEditor";

import Distribution from "./Distribution";

const tabs = {summary:"Resumen", ledger:"Movimientos", pending:"Pendientes", materials:"Materiales", distribution:"Reparto"};
type Tab = keyof typeof tabs;
type Balance = {due:number; deposit_due:number; credit:number; forecast:number; provisional:number;
  services:{name:string; amount:number}[]};
type Movement = {id:number; source:string; date:string; customer:string; reservation:number|null;
  kind:string; method:string; amount:number; note:string; reason:string};
type Report = {
  totals:{net:number; payments:number; deposits:number; refunds:number};
  methods:{method:string; net:number}[];
  materials:{income:number; expense:number};
  distribution:{personal:number; home:number; fund:number; release:number};
  trend:{month:string; net:number; result:number}[];
  recent:Movement[]; page:number; pages:number; count:number;
  balances:Balance;
  pending:{id:number; name:string; names:string[]; payments:PaymentSummary; provisional:boolean}[];
};
const select = {interface:"popover", fill:"outline", labelPlacement:"stacked"} as const;
const monthLabel = new Intl.DateTimeFormat("es-ES", { month:"long" });
const formatDay = (day:string) => new Date(day + "T12:00").toLocaleDateString("es-ES");

function Metrics({items}: {items:[string, number][]}) {
  return <IonRow>{items.map(([label, amount], index) => <IonCol key={label} size="6" sizeLg="3">
    <IonCard color={index === 0 ? "primary" : undefined}>
      <IonCardHeader><IonCardSubtitle>{label}</IonCardSubtitle></IonCardHeader>
      <IonCardContent><IonCardTitle>{euro(amount)}</IonCardTitle></IonCardContent>
    </IonCard>
  </IonCol>)}</IonRow>;
}

function Summary({report, pending}: {report:Report; pending:()=>void}) {
  const {totals, materials, trend, balances, distribution} = report;
  const business = totals.net + materials.income - materials.expense - distribution.personal - distribution.home;
  const reserved = distribution.fund - distribution.release;
  const max = Math.max(...trend.map(t => Math.abs(t.net)), 1);
  const last = trend[trend.length-1];
  const previous = trend[trend.length-2];
  const diff = last.net - previous.net;
  return <>
    <Metrics items={[["Cobrado neto", totals.net], ["Señales recibidas", totals.deposits],
      ["Otros cobros", totals.payments], ["Devoluciones", totals.refunds]]}/>
    <IonRow><IonCol><IonCard>
      <IonItem lines="none"><IonLabel className="ion-text-wrap">Resultado con materiales
        <IonNote> · Ingresos {euro(materials.income)} · Gastos {euro(materials.expense)}</IonNote>
      </IonLabel><IonText slot="end">{euro(totals.net + materials.income - materials.expense)}</IonText></IonItem>
    </IonCard></IonCol></IonRow>
    <IonItem lines="none"><IonLabel>Repartos del periodo</IonLabel></IonItem>
    <Metrics items={[["Cuenta personal", distribution.personal], ["Hogar", distribution.home],
      ["Reservado para gastos", distribution.fund], ["Liberado del fondo", distribution.release]]}/>
    <IonRow><IonCol><IonCard>
      <IonItem><IonLabel className="ion-text-wrap">Variación del saldo del negocio tras retiradas</IonLabel>{euro(business)}</IonItem>
      <IonItem lines="none"><IonLabel className="ion-text-wrap">Variación del disponible tras ajustar el fondo</IonLabel>{euro(business-reserved)}</IonItem>
      <IonCardContent>Solo se incluyen movimientos del periodo seleccionado. Consulta el saldo acumulado en Reparto.</IonCardContent>
    </IonCard></IonCol></IonRow>
    <IonRow>
      <IonCol size="12" sizeLg="7"><IonCard>
        <IonCardHeader><IonCardTitle>Evolución de cobros netos</IonCardTitle>
          <IonCardSubtitle>{last.month} frente a {previous.month} · {diff > 0 ? "+" : ""}{euro(diff)}
            {previous.net > 0 && " (" + (diff/previous.net).toLocaleString("es-ES",{style:"percent",maximumFractionDigits:1}) + ")"}
          </IonCardSubtitle>
        </IonCardHeader>
        <IonCardContent>
          <IonNote>Meses completos hasta el mes de referencia, incluido el mes en curso si corresponde.</IonNote>
          {trend.map(t => <IonRow className="ion-align-items-center" key={t.month}>
            <IonCol size="auto">{t.month}</IonCol>
            <IonCol><IonProgressBar color={t.net < 0 ? "danger" : "primary"} value={Math.abs(t.net)/max}
              aria-label={t.month + " · " + euro(t.net)}/></IonCol>
            <IonCol size="auto">{euro(t.net)}</IonCol>
          </IonRow>)}
        </IonCardContent>
      </IonCard></IonCol>
      <IonCol size="12" sizeLg="5"><IonCard>
        <IonCardHeader><IonCardTitle>Neto por método</IonCardTitle></IonCardHeader>
        {!report.methods.length && <IonCardContent>Sin cobros en este periodo.</IonCardContent>}
        {report.methods.map(m => <IonItem key={m.method}><IonLabel>{m.method}</IonLabel>{euro(m.net)}</IonItem>)}
        <IonCardHeader><IonCardTitle>Ingresos por servicio</IonCardTitle></IonCardHeader>
        {balances.services.map(s => <IonItem key={s.name}><IonLabel className="ion-text-wrap">{s.name}</IonLabel>{euro(s.amount)}</IonItem>)}
        <IonCardContent>Estimación proporcional al precio actual de cada servicio tras descuentos. El desplazamiento se muestra aparte.</IonCardContent>
      </IonCard></IonCol>
    </IonRow>
    <IonItem lines="none"><IonLabel className="ion-text-wrap">Reservas · situación actual, sin filtro de fechas</IonLabel>
      <IonButton slot="end" onClick={pending}>Gestionar</IonButton></IonItem>
    <Metrics items={[["Por cobrar", balances.due],["Señales pendientes", balances.deposit_due],
      ["Saldo a favor", balances.credit],["Previsión futura", balances.forecast]]}/>
    <IonRow><IonCol><IonNote>Las señales pendientes ya están incluidas en el saldo por cobrar. La previsión incluye el valor
      de las citas futuras pendientes o confirmadas, incluso si hay anticipos. Importe provisional adicional por valorar · {euro(balances.provisional)}.</IonNote></IonCol></IonRow>
  </>;
}

function History({report, summary, go, open}: {
  report:Report; summary:boolean; go:(n:number)=>void; open:(id:number)=>void;
}) {
  return <IonRow><IonCol><IonCard>
    <IonCardHeader><IonCardTitle>{summary ? "Últimos movimientos" : "Historial · " + report.count}</IonCardTitle></IonCardHeader>
    {!report.recent.length && <IonCardContent>Sin movimientos en este periodo.</IonCardContent>}
    <IonList>{report.recent.map(m => <IonItem key={m.source + m.id} button={!!m.reservation}
      detail={!!m.reservation} onClick={() => m.reservation && open(m.reservation)}>
      <IonLabel className="ion-text-wrap">
        <IonText>{m.customer} · {m.reservation ? "Reserva #" + m.reservation : m.reason}</IonText>
        <IonNote> · {formatDay(m.date)} · {m.kind} · {m.method}{m.note && " · " + m.note}</IonNote>
      </IonLabel>
      <IonText color={m.amount < 0 ? "danger" : "primary"} slot="end">{euro(m.amount)}</IonText>
    </IonItem>)}</IonList>
    {report.pages > 1 && <IonItem lines="none">
      {summary ? <IonButton onClick={() => go(1)}>Ver todos</IonButton> : <>
        <IonButton fill="clear" disabled={report.page <= 1} onClick={() => go(report.page-1)}>Anterior</IonButton>
        <IonLabel className="ion-text-center">{report.page} / {report.pages}</IonLabel>
        <IonButton fill="clear" disabled={report.page >= report.pages} onClick={() => go(report.page+1)}>Siguiente</IonButton>
      </>}
    </IonItem>}
  </IonCard></IonCol></IonRow>;
}

export default function Finances() {
  return <IonPage><PageHeader title="Finanzas"/><FinanceContent/></IonPage>;
}

export function FinanceContent() {
  const now = new Date();
  const today = local(now.toISOString()).slice(0,10);
  const [tab, change] = useState<Tab>("summary");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()+1);
  const [start, setStart] = useState(today.slice(0,8)+"01");
  const [end, setEnd] = useState(today);
  const [page, go] = useState(1);
  const [search, find] = useState("");
  const [revision, refresh] = useState(0);
  const [result, setResult] = useState<{key:string; data:Report}>();
  const [error, fail] = useState(false);
  const [toast, notify] = useState("");
  const [payment, pay] = useState<Reservation|null>(null);
  const [editing, edit] = useState(false);
  const pending = tab === "pending";
  const invalid = !pending && year === -1 && start > end;
  const params = new URLSearchParams({scope:tab,page:String(page)});
  if (!pending) {
    if (year === -1) { params.set("start",start); params.set("end",end); }
    if (year > 0) {
      params.set("year",String(year));
      if (month) params.set("month",String(month));
    }
  }
  const key = params.toString();
  const report = result?.key === key ? result.data : null;
  useIonViewWillEnter(() => refresh(n=>n+1));
  useEffect(() => {
    if (invalid || tab==="distribution") return;
    const controller = new AbortController();
    fail(false);
    setResult(undefined);
    apiFetch<Report>("/dashboard/finances/?"+key,{signal:controller.signal})
      .then(data => { if (!controller.signal.aborted) setResult({key,data}); })
      .catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => controller.abort();
  },[key,revision,invalid,tab]);

  function switchTab(value:Tab) {change(value); go(1); find("");}
  async function open(id:number) {
    try { pay(await apiFetch<Reservation>("/reservations/"+id+"/")); }
    catch { notify("No se pudo abrir la reserva."); }
  }
  const rows = report?.pending?.filter(r => normalize(["#"+r.id,r.name,...r.names].join(" ")).includes(normalize(search.trim())));
  return <>
    <IonContent><IonGrid className="hbg-main ion-padding">
      <IonSegment scrollable value={tab} onIonChange={e => switchTab(e.detail.value as Tab)}>
        {Object.entries(tabs).map(([id,title]) => <IonSegmentButton key={id} value={id}>{title}</IonSegmentButton>)}
      </IonSegment>
      {tab==="distribution" ? <Distribution key={revision}/> : <>
      {!pending && <IonRow className="ion-align-items-center">
        <IonCol size="6" sizeLg="3">
          <IonSelect {...select} label="Periodo" value={year} onIonChange={e=>{setYear(e.detail.value);go(1);}}>
            <IonSelectOption value={0}>Histórico</IonSelectOption>
            <IonSelectOption value={-1}>Personalizado</IonSelectOption>
            {Array.from({length:11},(_,i)=>now.getFullYear()+1-i).map(y=><IonSelectOption key={y} value={y}>{y}</IonSelectOption>)}
          </IonSelect>
        </IonCol>
        {year > 0 && <IonCol size="6" sizeLg="3">
          <IonSelect {...select} label="Mes" value={month} onIonChange={e=>{setMonth(e.detail.value);go(1);}}>
            <IonSelectOption value={0}>Todo el año</IonSelectOption>
            {Array.from({length:12},(_,i)=><IonSelectOption key={i} value={i+1}>{monthLabel.format(new Date(year,i,1))}</IonSelectOption>)}
          </IonSelect>
        </IonCol>}
        {year === -1 && [start,end].map((day,i)=><IonCol key={i} size="12" sizeLg="3">
          <IonAccordionGroup><IonAccordion>
            <IonItem slot="header">{i?"Hasta":"Desde"} · {formatDay(day)}</IonItem>
            <IonDatetime slot="content" presentation="date" firstDayOfWeek={1} locale="es-ES" value={day}
              max={String(now.getFullYear()+1)} onIonChange={e=>{
                if(typeof e.detail.value==="string"){(i?setEnd:setStart)(e.detail.value.slice(0,10));go(1);}
              }}/>
          </IonAccordion></IonAccordionGroup>
        </IonCol>)}
        <IonCol size="auto">{tab==="materials" ? <IonButton onClick={()=>edit(true)}>Añadir movimiento</IonButton>
          : <IonButton onClick={()=>switchTab("pending")}>Registrar cobro</IonButton>}</IonCol>
      </IonRow>}
      {invalid ? <IonText color="danger">Revisa el orden de las fechas.</IonText> :
        error ? <IonButton onClick={()=>refresh(n=>n+1)}>Error al cargar · Reintentar</IonButton> :
        !report ? <IonSpinner/> : <>
          {tab==="summary" && <Summary report={report} pending={()=>switchTab("pending")}/>}
          {tab==="materials" && <Metrics items={[["Balance de materiales",report.materials.income-report.materials.expense],
            ["Ingresos",report.materials.income],["Gastos",report.materials.expense]]}/>}
          {pending ? <>
            <IonSearchbar placeholder="Clienta o número de reserva" value={search} onIonInput={e=>find(e.detail.value??"")}/>
            <IonNote>Todas las fechas · Incluye saldos a favor y señales retenidas.</IonNote>
            <IonList>{rows?.map(r=><IonItem button key={r.id} onClick={()=>open(r.id)}>
              <IonLabel className="ion-text-wrap">#{r.id} · {r.name} <PaymentBadge balance={r.payments}/>
                <IonNote> · Cobrado {euro(r.payments.paid)} · {r.payments.credit ? "A favor "+euro(r.payments.credit) :
                  "Pendiente "+euro(r.payments.due)}</IonNote>
              </IonLabel><IonText slot="end">Gestionar</IonText>
            </IonItem>)}</IonList>
            {!rows?.length && <IonItem>Sin reservas pendientes para esta búsqueda.</IonItem>}
          </> : <History report={report} summary={tab==="summary"} open={open}
            go={n=>{if(tab==="summary") change("ledger");go(n);}}/>}
        </>}
      </>}
    </IonGrid></IonContent>
    {payment && <Payments row={payment} close={()=>pay(null)} update={pay}
      done={()=>{pay(null);refresh(n=>n+1);notify("Movimiento guardado.");}}/>}
    {editing && <MaterialEditor close={()=>edit(false)} done={date=>{
      edit(false);go(1);setYear(Number(date.slice(0,4)));setMonth(Number(date.slice(5,7)));
      refresh(n=>n+1);notify("Movimiento guardado.");
    }}/>}
    <IonToast isOpen={!!toast} message={toast} duration={2800} onDidDismiss={()=>notify("")}/>
  </>;
}
