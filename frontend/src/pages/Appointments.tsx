import { IonCard, IonCardContent, IonCardTitle, IonContent, IonGrid, IonIcon, IonPage, IonText } from "@ionic/react";
import { calendarOutline } from "ionicons/icons";
import PageHeader from "../components/PageHeader";

export default function Appointments() {
  return (
    <IonPage>
      <PageHeader/>
      <IonContent>
        <IonGrid className="hbg-main">
          <IonText role="heading" aria-level={1} className="hbg-heading">Mis citas</IonText>
          <IonCard className="ion-padding ion-text-center ion-margin-top">
            <IonIcon icon={calendarOutline} color="primary" size="large"/>
            <IonCardTitle>En desarrollo</IonCardTitle>
            <IonCardContent>Aquí podrás consultar tu agenda y organizar las reservas de tus clientas.</IonCardContent>
          </IonCard>
        </IonGrid>
      </IonContent>
    </IonPage>
  );
}
