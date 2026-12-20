import {
  IonList, IonItem, IonIcon, IonLabel, IonFooter, IonContent, IonMenu, IonMenuToggle, IonRouterOutlet, IonSplitPane,
} from "@ionic/react";
import { calendarOutline, logOutOutline, locationOutline, flowerOutline, peopleOutline } from "ionicons/icons";
import Customers from "../pages/Customers";
import { useLocation, Route } from "react-router-dom";
import Brand from "../components/Brand";
import Appointments from "../pages/Appointments";
import Services from "../pages/Services";
import Locations from "../pages/Locations";


const sections = [
  { path: "/appointments", label: "Mis citas", icon: calendarOutline, page: Appointments },
  { path: "/customers", label: "Clientas", icon: peopleOutline, page: Customers },
  { path: "/services", label: "Servicios", icon: flowerOutline, page: Services },
  { path: "/locations", label: "Ubicaciones", icon: locationOutline, page: Locations },
];

function signOut() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  window.location.replace("/login");
}

export default function AppLayout() {
  const { pathname } = useLocation();
  return (
    <IonSplitPane className="hbg-layout" when="lg" contentId="main-content">
      <IonMenu contentId="main-content">
        <IonContent className="ion-padding">
          <Brand/>
          <IonList lines="none" aria-label="Menú principal">
            {sections.map(({ path, label, icon }) => (
              <IonMenuToggle key={path} autoHide={false}>
                <IonItem routerLink={path} routerDirection="root" detail={false}
                  aria-current={pathname === path ? "page" : undefined}>
                  <IonIcon slot="start" icon={icon}/><IonLabel>{label}</IonLabel>
                </IonItem>
              </IonMenuToggle>
            ))}
          </IonList>
        </IonContent>
        <IonFooter className="ion-no-border ion-padding">
          <IonItem button lines="none" detail={false} onClick={signOut}>
            <IonIcon slot="start" icon={logOutOutline}/><IonLabel>Cerrar sesión</IonLabel>
          </IonItem>
        </IonFooter>
      </IonMenu>
      <IonRouterOutlet id="main-content">
        {sections.map(({ path, page: Page }) => <Route key={path} path={path} element={<Page />} />)}
      </IonRouterOutlet>
    </IonSplitPane>
  );
}
