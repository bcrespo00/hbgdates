import {
  IonContent, IonMenu, IonMenuToggle, IonRouterOutlet, IonSplitPane,
} from "@ionic/react";
import { CalendarDays, LogOut, MapPin, MirrorRound } from "lucide-react";
import { NavLink, Route } from "react-router-dom";
import Brand from "../components/Brand";
import Appointments from "../pages/Appointments";
import Services from "../pages/Services";
import Locations from "../pages/Locations";
import "./AppLayout.css";

const sections = [
  { path: "/appointments", label: "Mis citas", icon: CalendarDays, page: Appointments },
  { path: "/services", label: "Servicios", icon: MirrorRound, page: Services },
  { path: "/locations", label: "Ubicaciones", icon: MapPin, page: Locations },
];

function signOut() {
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
  window.location.replace("/login");
}

export default function AppLayout() {
  return (
    <IonSplitPane className="hbg-layout" when="lg" contentId="main-content">
      <IonMenu contentId="main-content">
        <IonContent>
          <div className="hbg-sidebar">
            <Brand />
            <nav aria-label="Menú principal">
              {sections.map(({ path, label, icon: Icon }) => (
                <IonMenuToggle key={path} autoHide={false}>
                  <NavLink to={path}>
                    <Icon size={20} aria-hidden="true" />{label}
                  </NavLink>
                </IonMenuToggle>
              ))}
            </nav>
            <footer>
              <button type="button" onClick={signOut}>
                <LogOut size={18} aria-hidden="true" />Cerrar sesión
              </button>
            </footer>
          </div>
        </IonContent>
      </IonMenu>
      <IonRouterOutlet id="main-content">
        {sections.map(({ path, page: Page }) => <Route key={path} path={path} element={<Page />} />)}
      </IonRouterOutlet>
    </IonSplitPane>
  );
}
