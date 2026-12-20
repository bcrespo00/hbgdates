import { IonContent, IonPage } from "@ionic/react";
import { Eye, EyeOff } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import Brand from "../components/Brand";
import { ApiError } from "../services/api";
import { login } from "../services/authService";
import "./Login.css";

export default function Login() {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setError("");
    setLoading(true);
    try {
      const response = await login({
        username: String(data.get("username")).trim(),
        password: String(data.get("password")),
      });
      localStorage.setItem("access_token", response.access);
      localStorage.setItem("refresh_token", response.refresh);
      form.reset();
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
    <IonPage className="hbg-page">
      <IonContent>
        <main className="hbg-login">
          <form className="hbg-card" onSubmit={handleLogin} aria-busy={loading}>
            <Brand />
            <h1>Iniciar sesión</h1>
            <label htmlFor="username">Nombre de usuario</label>
            <input id="username" name="username" autoComplete="username" autoCapitalize="none" required />
            <label htmlFor="password">Contraseña</label>
            <div className="hbg-password">
              <input id="password" name="password" type={visible ? "text" : "password"}
                autoComplete="current-password" required />
              <button type="button" aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
                onClick={() => setVisible(!visible)}>
                {visible ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
            </div>
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="hbg-primary" disabled={loading}>
              {loading ? "Entrando…" : "Entrar"}
            </button>
          </form>
        </main>
      </IonContent>
    </IonPage>
  );
}
