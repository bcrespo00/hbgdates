import {
  IonButton, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle,
  IonCol, IonContent, IonGrid, IonIcon, IonItem, IonPage, IonRow, IonSearchbar,
  IonSegment, IonSegmentButton, IonLabel, IonSpinner, IonText, IonToast,
} from "@ionic/react";
import { addOutline, archiveOutline, createOutline, trashOutline, arrowUndoOutline } from "ionicons/icons";
import { useState, type ReactNode } from "react";
import PageHeader from "./PageHeader";

type Props<T> = {
  title: string; add: string; filters: readonly string[]; filter: string;
  select: (filter: string) => void; query: string; search: (value: string) => void;
  status: "loading" | "ready" | "error"; retry: () => void; empty: string;
  items: T[]; archived: boolean; remove?: boolean;
  name: (item: T) => string; badge: (item: T) => string;
  details: (item: T) => ReactNode; extra?: ReactNode; children: ReactNode;
  create: () => void; edit: (item: T) => void; view?: (item: T) => void;
  archive: (item: T) => void; restore: (item: T) => void;
  message: string; clear: () => void;
};

export function useCatalog<F extends string, T>(initial: F) {
  const [filter, setFilter] = useState<F>(initial);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [action, setAction] = useState<T | null>(null);
  function select(value: string) {
    setFilter(value as F);
    setQuery("");
  }
  function done(text: string) {
    setAction(null);
    setMessage(text);
    refresh(n => n + 1);
  }
  const controls = { filter, select, query, search: setQuery, message, clear: () => setMessage(""),
    retry: () => refresh(n => n + 1), status };
  return { controls, action, setAction, done, revision, setStatus };
}

export const normalize = (text: string) =>
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export default function Catalog<T extends { id: number }>(p: Props<T>) {
  const remove = p.remove ? "Eliminar" : "Archivar";
  return (
    <IonPage>
      <PageHeader/>
      <IonContent>
        <IonGrid className="hbg-main">
          <IonRow className="ion-align-items-center">
            <IonCol><IonText role="heading" aria-level={1} className="hbg-heading">{p.title}</IonText></IonCol>
            {!p.archived && <IonCol size="auto">
              <IonButton onClick={p.create}><IonIcon slot="start" icon={addOutline}/>{p.add}</IonButton>
            </IonCol>}
          </IonRow>
          <IonRow className="ion-align-items-center ion-margin-vertical">
            <IonCol size="12" sizeLg="auto">
              <IonSegment scrollable value={p.filter} aria-label={"Filtrar " + p.title.toLowerCase()}
                onIonChange={e => { if (e.detail.value) p.select(String(e.detail.value)); }}>
                {p.filters.map(label => <IonSegmentButton key={label} value={label}><IonLabel>{label}</IonLabel></IonSegmentButton>)}
              </IonSegment>
            </IonCol>
            {p.extra && <IonCol size="12" sizeMd="5" sizeLg="3">{p.extra}</IonCol>}
            <IonCol>
              <IonSearchbar value={p.query} placeholder={"Buscar " + p.title.toLowerCase()}
                aria-label={"Buscar " + p.title.toLowerCase()} onIonInput={e => p.search(e.detail.value ?? "")}/>
            </IonCol>
          </IonRow>
          {p.status === "loading" ? <IonSpinner aria-label="Cargando"/> :
            p.status === "error" ? <IonItem role="alert">No se pudo cargar el listado.
              <IonButton slot="end" onClick={p.retry}>Reintentar</IonButton></IonItem> :
            !p.items.length ? <IonCard className="ion-text-center ion-padding"><IonCardContent>{p.empty}</IonCardContent></IonCard> :
            <IonRow>{p.items.map(item => (
              <IonCol size="12" sizeMd="6" sizeXl="4" key={item.id}>
                <IonCard>
                  <IonCardHeader>
                    <IonCardSubtitle color="primary">{p.badge(item)}</IonCardSubtitle>
                    <IonCardTitle>{p.name(item)}</IonCardTitle>
                  </IonCardHeader>
                  <IonCardContent>{p.details(item)}</IonCardContent>
                  <IonItem lines="none">
                    {p.view && <IonButton fill="clear" onClick={() => p.view?.(item)}>Ver ficha</IonButton>}
                    {p.archived ? <IonButton fill="clear" onClick={() => p.restore(item)}>
                      <IonIcon slot="start" icon={arrowUndoOutline}/>{p.remove ? "Recuperar" : "Restaurar"}
                    </IonButton> : <>
                      <IonButton fill="clear" onClick={() => p.edit(item)}><IonIcon slot="start" icon={createOutline}/>Editar</IonButton>
                      <IonButton slot="end" fill="clear" aria-label={remove + " " + p.name(item)} onClick={() => p.archive(item)}>
                        <IonIcon slot="icon-only" icon={p.remove ? trashOutline : archiveOutline}/>
                      </IonButton>
                    </>}
                  </IonItem>
                </IonCard>
              </IonCol>
            ))}</IonRow>}
        </IonGrid>
        {p.children}
        <IonToast isOpen={!!p.message} message={p.message} duration={2300} onDidDismiss={p.clear}/>
      </IonContent>
    </IonPage>
  );
}
