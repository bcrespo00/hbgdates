import { IonButtons, IonHeader, IonMenuButton, IonToolbar } from "@ionic/react";
import Brand from "./Brand";

export default function PageHeader() {
  return (
    <IonHeader className="hbg-header ion-no-border">
      <IonToolbar>
        <IonButtons slot="start">
          <IonMenuButton aria-label="Abrir menú" />
        </IonButtons>
        <Brand />
      </IonToolbar>
    </IonHeader>
  );
}
