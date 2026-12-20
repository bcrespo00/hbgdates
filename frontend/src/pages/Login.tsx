import { IonButton, IonCard, IonCardContent, IonCardTitle, IonContent, IonGrid, IonIcon, IonInput, IonPage, IonText } from "@ionic/react";
import { eyeOutline, eyeOffOutline } from "ionicons/icons";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Brand from "../components/Brand";
import { ApiError } from "../services/api";
import { login } from "../services/authService";


export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    if (!username.trim() || !password) return setError("Indica el usuario y la contraseña.");
    setError("");
    setLoading(true);
    try {
      const response = await login({ username: username.trim(), password });
      localStorage.setItem("access_token", response.access);
      localStorage.setItem("refresh_token", response.refresh);
      setUsername("");
      setPassword("");
      setVisible(false);
      navigate("/appointments", { replace: true });
    } catch (reason) {
      setError(reason instanceof ApiError && [400, 401].includes(reason.status)
        ? "Usuario o contraseña incorrectos."
        : "No se pudo iniciar sesión. Comprueba la conexión e inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <IonPage>
      <IonContent className="hbg-login">
        <IonGrid>
          <IonCard className="ion-padding">
            <IonCardContent>
              <Brand/>
              <IonCardTitle className="ion-margin-vertical">Iniciar sesión</IonCardTitle>
              <form onSubmit={handleLogin} aria-busy={loading}>
                <IonInput id="username" label="Nombre de usuario" labelPlacement="stacked" fill="outline"
                  autocomplete="username" autocapitalize="none" required value={username}
                  onIonInput={e => setUsername(e.detail.value ?? "")}/>
                <IonInput id="password" className="ion-margin-vertical" label="Contraseña" labelPlacement="stacked"
                  fill="outline" type={visible ? "text" : "password"} autocomplete="current-password"
                  required value={password} onIonInput={e => setPassword(e.detail.value ?? "")}>
                  <IonButton slot="end" fill="clear" type="button" aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
                    onClick={() => setVisible(!visible)}>
                    <IonIcon slot="icon-only" icon={visible ? eyeOffOutline : eyeOutline}/>
                  </IonButton>
                </IonInput>
                {error && <IonText color="danger" role="alert">{error}</IonText>}
                <IonButton type="submit" expand="block" disabled={loading}>{loading ? "Entrando…" : "Entrar"}</IonButton>
              </form>
            </IonCardContent>
          </IonCard>
        </IonGrid>
      </IonContent>
    </IonPage>
  );
}
