import { IonButton, IonContent, IonPage, IonSpinner, IonText, IonToast } from "@ionic/react";
import { useEffect, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { AuthContext, type Profile } from "../services/authContext";
import { apiFetch, clearSession, persistSession, sessionStore } from "../services/api";
import { login } from "../services/authService";
import type { LoginRequest } from "../models/Auth";
import Login from "../pages/Login";
import PublicBooking from "../pages/PublicBooking";
import {calendarRoutes} from "../models/Calendar";

const routes = ["/appointments", "/locations", "/services", "/customers", "/dashboard/summary", "/dashboard/finances", ...Object.keys(calendarRoutes)];

export default function AuthProvider({children}: {children: ReactNode}) {
  const location = useLocation();
  const [user, setUser] = useState<Profile | null>(null);
  const [phase, setPhase] = useState<"checking" | "ready" | "offline">("checking");
  const [revision, retry] = useState(0);
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    let active = true;
    const store = sessionStore();
    const refresh = store.getItem("refresh_token");
    const access = store.getItem("access_token");
    function expire() {
      if (!active) return;
      setUser(null);
      setExpired(true);
      setPhase("ready");
    }
    function sync(event: StorageEvent) {
      if ((!event.key || event.key === "refresh_token") && sessionStore() === localStorage)
        window.location.reload();
    }
    const check = (initial = false) => {
      if (!refresh && !access) {
        setPhase("ready");
        return;
      }
      apiFetch<Profile>("/me/").then(profile => {
        if (active && store.getItem("refresh_token") === refresh) {
          setUser(profile);
          setPhase("ready");
        }
      }).catch(() => {
        if (initial && active && (store.getItem("refresh_token") || store.getItem("access_token"))) setPhase("offline");
      });
    };
    check(true);
    const visible = () => { if (!document.hidden) check(); };
    window.addEventListener("hbg:expired", expire);
    window.addEventListener("storage", sync);
    document.addEventListener("visibilitychange", visible);
    return () => {
      active = false;
      window.removeEventListener("hbg:expired", expire);
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [revision]);

  async function signIn(credentials: LoginRequest, remember: boolean) {
    const tokens = await login(credentials);
    persistSession(tokens, remember);
    setExpired(false);
    setPhase("checking");
    retry(n => n + 1);
  }

  async function signOut(all: boolean) {
    await apiFetch("/logout/", {
      method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({all}),
    });
    clearSession();
    window.location.replace("/login");
  }

  if(location.pathname==="/reservar") return <PublicBooking/>;
  if(location.pathname==="/agenda") return <Navigate replace to="/calendar/agenda"/>;
  const target = routes.includes(location.state?.from) ? location.state.from : "/appointments";
  const privateRoute = routes.includes(location.pathname);
  return (
    <AuthContext.Provider value={{user, signIn, signOut, updateProfile:setUser}}>
      {phase !== "ready" ? <IonPage><IonContent className="ion-padding ion-text-center">
        {phase === "checking" ? <IonSpinner aria-label="Validando sesión"/> : <>
          <IonText>No se ha podido comprobar tu sesión. Revisa la conexión.</IonText>
          <IonButton expand="block" onClick={() => {setPhase("checking"); retry(n => n + 1);}}>Reintentar</IonButton>
        </>}
      </IonContent></IonPage> : user ?
        (privateRoute ? children : <Navigate replace to={target}/>) :
        location.pathname === "/login" ? <Login/> :
          <Navigate replace to="/login" state={{from:privateRoute ? location.pathname : "/appointments"}}/>}
      <IonToast isOpen={expired} message="Tu sesión ha caducado o se ha cerrado. Vuelve a iniciar sesión."
        duration={5000} onDidDismiss={() => setExpired(false)}/>
    </AuthContext.Provider>
  );
}
