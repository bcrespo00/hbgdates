import {
  IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonModal, IonText, IonTitle, IonToolbar,
} from "@ionic/react";
import type { ReactNode } from "react";

type Props = {
  summary?: ReactNode; title: string; busy: boolean; error: string; confirm?: string; danger?: boolean;
  close: () => void; submit: () => void; children: ReactNode;
};

export default function Editor({summary, title, busy, error, confirm, danger, close, submit, children}: Props) {
  return (
    <IonModal className={summary ? "booking-modal" : undefined} isOpen aria-label={title} canDismiss={!busy} onDidDismiss={close}>
      <IonHeader><IonToolbar><IonTitle>{title}</IonTitle></IonToolbar></IonHeader>
      <IonContent className="ion-padding">
        <form onSubmit={event => { event.preventDefault(); submit(); }}>
          {children}
        </form>
      </IonContent>
      <IonFooter>
        {summary}
        {error && <IonToolbar><IonText color="danger" role="alert" className="ion-padding-horizontal">{error}</IonText></IonToolbar>}
        <IonToolbar>
          <IonButtons slot="start"><IonButton disabled={busy} onClick={close}>{confirm ? "Cancelar" : "Cerrar ficha"}</IonButton></IonButtons>
          {confirm && <IonButtons slot="end"><IonButton fill="solid" color={danger ? "danger" : "primary"}
            disabled={busy} onClick={submit}>{busy ? "Procesando…" : confirm}</IonButton></IonButtons>}
        </IonToolbar>
      </IonFooter>
    </IonModal>
  );
}
