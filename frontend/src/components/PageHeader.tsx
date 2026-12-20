import {
  IonButtons, IonHeader, IonMenuButton, IonTitle, IonToolbar,
} from "@ionic/react";
import AccountActions from "./AccountActions";
import { useContext } from "react";
import { AuthContext } from "../services/authContext";

export default function PageHeader({ title }: { title: string }) {
  const user = useContext(AuthContext)?.user;
  return (
    <IonHeader className="hbg-header ion-no-border">
      <IonToolbar color="primary" mode="md">
        <IonButtons slot="start">
          <IonMenuButton aria-label="Abrir menú"/>
        </IonButtons>
        <IonTitle className="hbg-heading" role="heading" aria-level={1}>{title}</IonTitle>
        {user && <IonButtons slot="end"><AccountActions/></IonButtons>}
      </IonToolbar>
    </IonHeader>
  );
}
