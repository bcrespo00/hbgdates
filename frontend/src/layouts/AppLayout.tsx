import {
  IonAccordion, IonAccordionGroup, IonHeader, IonToolbar,
  IonList, IonItem, IonIcon, IonLabel, IonContent, IonMenu, IonMenuToggle, IonRouterOutlet, IonSplitPane,
} from "@ionic/react";
import { calendarOutline, locationOutline, flowerOutline, peopleOutline, gridOutline, walletOutline } from "ionicons/icons";
import Finances from "../pages/Finances";
import Dashboard from "../pages/Dashboard";
import CalendarPage from "../pages/CalendarPage";
import {calendarRoutes} from "../models/Calendar";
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
const financePath = "/dashboard/finances";
const summaryPath = "/dashboard/summary";

export default function AppLayout() {
  const { pathname } = useLocation();
  return (
    <IonSplitPane className="hbg-layout" when="lg" contentId="main-content">
      <IonMenu contentId="main-content">
        <IonHeader className="ion-no-border">
          <IonToolbar color="primary" className="ion-text-center">
            <Brand inheritColor/>
          </IonToolbar>
        </IonHeader>
        <IonContent className="ion-padding">
          <IonList lines="none" aria-label="Menú principal">
            {sections.map(({ path, label, icon }) => (
              <IonMenuToggle key={path} autoHide={false}>
                <IonItem routerLink={path} routerDirection="root" detail={false}
                  aria-current={pathname === path ? "page" : "false"}>
                  <IonIcon slot="start" icon={icon}/><IonLabel>{label}</IonLabel>
                </IonItem>
              </IonMenuToggle>
            ))}
            <IonAccordionGroup value={pathname.startsWith("/dashboard/") ? "dashboard" : pathname.startsWith("/calendar/")?"calendar":undefined}>
              <IonAccordion value="calendar">
                <IonItem slot="header" lines="none">
                  <IonIcon slot="start" icon={calendarOutline}/><IonLabel>Calendario</IonLabel>
                </IonItem>
                <IonList slot="content">
                  {Object.entries(calendarRoutes).map(([path,title])=><IonMenuToggle key={path} autoHide={false}>
                    <IonItem routerLink={path} routerDirection="root" detail={false} className="ion-margin-start"
                      aria-current={pathname===path?"page":"false"}><IonLabel>{title}</IonLabel></IonItem>
                  </IonMenuToggle>)}
                </IonList>
              </IonAccordion>
              <IonAccordion value="dashboard">
                <IonItem slot="header" lines="none">
                  <IonIcon slot="start" icon={gridOutline}/><IonLabel>Panel de control</IonLabel>
                </IonItem>
                <IonList slot="content">
                <IonMenuToggle autoHide={false}>
                  <IonItem routerLink={summaryPath} routerDirection="root" detail={false}
                    className="ion-margin-start" aria-current={pathname === summaryPath ? "page" : "false"}>
                    <IonIcon slot="start" icon={gridOutline}/><IonLabel>Resumen</IonLabel>
                  </IonItem>
                </IonMenuToggle>
                <IonMenuToggle autoHide={false}>
                  <IonItem routerLink={financePath} routerDirection="root" detail={false}
                    className="ion-margin-start" aria-current={pathname === financePath ? "page" : "false"}>
                    <IonIcon slot="start" icon={walletOutline}/><IonLabel>Finanzas</IonLabel>
                  </IonItem>
                </IonMenuToggle>
                </IonList>
              </IonAccordion>
            </IonAccordionGroup>
          </IonList>
        </IonContent>
      </IonMenu>
      <IonRouterOutlet id="main-content">
        {Object.keys(calendarRoutes).map(path=><Route key={path} path={path} element={<CalendarPage path={path}/>}/>)}
        <Route path={financePath} element={<Finances/>}/>
        <Route path={summaryPath} element={<Dashboard/>}/>
        {sections.map(({ path, page: Page }) => <Route key={path} path={path} element={<Page />} />)}
      </IonRouterOutlet>
    </IonSplitPane>
  );
}
