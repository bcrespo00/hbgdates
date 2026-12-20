import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonInput,
  IonInputPasswordToggle,
  IonLabel,
  IonPage,
} from "@ionic/react";

import { useState } from "react";

import "./Login.css";
import { login } from "../services/authService";
import { useNavigate } from "react-router-dom";

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleLogin = async () => {
    setError(null);
    setLoading(true);

    try {
      const response = await login({ username, password });
      localStorage.setItem("access_token", response.access);
      localStorage.setItem("refresh_token", response.refresh);
      navigate("/appointments", { replace: true });
    } catch (error) {
      console.error(error);
      setError("Usuario o contraseña incorrectos");
    } finally {
      setLoading(false);
    }
  };

  return (
    <IonPage>
      <IonContent className="ion-padding" fullscreen>
        <div className="login-container">
          <IonCard>
            <IonCardHeader className="ion-text-center">
              <IonCardTitle>Iniciar sesión</IonCardTitle>
            </IonCardHeader>
            <IonCardContent>
              <IonLabel>Nombre de usuario</IonLabel>

              <IonInput
                placeholder="Inserte un nombre de usuario"
                className="p-b-12"
                value={username}
                fill="outline"
                onIonInput={(event) => setUsername(event.detail.value ?? "")}
              />

              <IonLabel>Contraseña</IonLabel>
              <IonInput
                placeholder="Inserte una contraseña"
                type="password"
                fill="outline"
                className="p-b-12"
                value={password}
                onIonInput={(event) => setPassword(event.detail.value ?? "")}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    handleLogin();
                  }
                }}
              >
                {" "}
                <IonInputPasswordToggle slot="end"></IonInputPasswordToggle>
              </IonInput>

              <IonButton onClick={handleLogin}>Iniciar sesión</IonButton>

              <IonButton fill="outline">Registrarse</IonButton>
            </IonCardContent>
          </IonCard>
        </div>
      </IonContent>
    </IonPage>
  );
}
