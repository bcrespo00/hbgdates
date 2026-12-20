import {
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonMenu,
  IonRouterOutlet,
  IonSplitPane,
  IonTitle,
  IonToolbar,
} from "@ionic/react";
import { MapPin, MirrorRound, NotebookTabs } from "lucide-react";
import { Route } from "react-router-dom";
import Appointments from "../pages/Appointments";
import Services from "../pages/Services";
import Locations from "../pages/Locations";

export default function AppLayout() {
  return (
    <IonSplitPane contentId="main-content">
      <IonMenu contentId="main-content">
        <IonHeader>
          <IonToolbar color="primary">
            <IonTitle>HBGDates</IonTitle>
          </IonToolbar>
        </IonHeader>

        <IonContent className="ion-padding">
          <IonItem className="p-l-0" lines="none" routerLink="/appointments">
            <NotebookTabs className="icon-menu" />
            <IonLabel className="m-l-15">Mis citas</IonLabel>
          </IonItem>
          <IonItem className="p-l-0" lines="none" routerLink="/services">
            <MirrorRound className="icon-menu" />
            <IonLabel className="m-l-15">Servicios</IonLabel>
          </IonItem>
          <IonItem className="p-l-0" lines="none" routerLink="/locations">
            <MapPin className="icon-menu" />
            <IonLabel className="m-l-15">Ubicaciones</IonLabel>
          </IonItem>
          <p>Perfil</p>
          <p>Salir</p>
        </IonContent>
      </IonMenu>

      <IonRouterOutlet id="main-content">
        <Route path="/appointments" element={<Appointments />} />
        <Route path="/services" element={<Services />} />
        <Route path="/locations" element={<Locations/>} />
      </IonRouterOutlet>
    </IonSplitPane>
  );
}
