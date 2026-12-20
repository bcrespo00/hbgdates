import { Navigate, Route } from "react-router-dom";
import { IonApp, IonRouterOutlet, setupIonicReact } from "@ionic/react";
import { IonReactRouter } from "@ionic/react-router";

/* Core CSS required for Ionic components to work properly */
import "@ionic/react/css/core.css";

/* Basic CSS for apps built with Ionic */
import "@ionic/react/css/normalize.css";
import "@ionic/react/css/structure.css";
import "@ionic/react/css/typography.css";

/* Optional CSS utils that can be commented out */
import "@ionic/react/css/padding.css";
import "@ionic/react/css/float-elements.css";
import "@ionic/react/css/text-alignment.css";
import "@ionic/react/css/text-transformation.css";
import "@ionic/react/css/flex-utils.css";
import "@ionic/react/css/display.css";

/**
 * Ionic Dark Mode
 * -----------------------------------------------------
 * For more info, please see:
 * https://ionicframework.com/docs/theming/dark-mode
 */

/* import '@ionic/react/css/palettes/dark.always.css'; */
/* import '@ionic/react/css/palettes/dark.class.css'; */
//import '@ionic/react/css/palettes/dark.system.css';

/* Theme variables */
import "./theme/variables.css";
import Login from "./pages/Login";
import AppLayout from "./layouts/AppLayout";

setupIonicReact();

const App: React.FC = () => {
  const token = localStorage.getItem("access_token");

  return (
    <IonApp>
      <IonReactRouter>
        <IonRouterOutlet>
          {/* Login */}
          <Route path="/login" element={<Login />} />

          {/* Appointments */}
          <Route path="/appointments" element={<AppLayout />} />

          <Route path="/services" element={<AppLayout />} />

          <Route path="/locations" element={<AppLayout />} />

          {/* Root */}
          <Route
            path="/"
            element={
              token ? (
                <Navigate to="/appointments" replace />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
        </IonRouterOutlet>
      </IonReactRouter>
    </IonApp>
  );
};

export default App;
