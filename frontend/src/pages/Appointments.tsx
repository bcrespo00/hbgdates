import {
  IonContent,
  IonHeader,
  IonPage,
  IonTitle,
  IonToolbar,
} from "@ionic/react";

export default function Appointments() {
  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonTitle>Citas</IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent fullscreen className="ion-padding" scroll-y="false">
        <h1>Mis citas</h1>
      </IonContent>
    </IonPage>
  );
}
