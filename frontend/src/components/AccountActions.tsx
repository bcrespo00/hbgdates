import { IonAlert, IonAvatar, IonButton, IonImg, IonList, IonPopover, IonIcon, IonInput, IonItem, IonLabel, IonText, IonToast } from "@ionic/react";
import { chevronDownOutline, personCircleOutline, keyOutline, logOutOutline } from "ionicons/icons";
import { useId, useRef, useState } from "react";
import { useAuth } from "../services/authContext";
import { apiFetch, ApiError } from "../services/api";
import Editor from "./Editor";
import ProfileEditor from "./ProfileEditor";

export default function AccountActions() {
  const { user, signOut } = useAuth();
  const trigger = useId();
  const menu = useRef<HTMLIonPopoverElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [logout, setLogout] = useState(false);
  const [password, setPassword] = useState(false);
  const [profile, setProfile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");

  function close() {
    setCurrent(""); setNext(""); setRepeat(""); setError(""); setPassword(false);
  }

  async function change() {
    if (busy) return;
    if (!current || !next || !repeat) return setError("Completa los tres campos.");
    if (next !== repeat) return setError("Las nuevas contraseñas no coinciden.");
    setBusy(true);
    try {
      await apiFetch("/password/", {method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({current_password:current, new_password:next})});
      close();
      setMessage("Contraseña actualizada. Se cerraron las demás sesiones.");
    } catch (reason) {
      setError(reason instanceof ApiError && reason.status === 400 ?
        Object.values(reason.details).flat().join(" ") : "No se pudo cambiar la contraseña. Inténtalo de nuevo.");
    } finally { setBusy(false); }
  }

  async function exit(all: boolean) {
    setBusy(true);
    try { await signOut(all); }
    catch {
      setBusy(false);
      setMessage("No se pudo cerrar la sesión. Comprueba la conexión e inténtalo de nuevo.");
    }
  }

  return <>
    <IonButton id={trigger} className="hbg-account" aria-label={"Cuenta de " + user?.name}
      aria-haspopup="dialog" aria-expanded={expanded} disabled={busy}>
      <IonText title={user?.name}>{user?.name}</IonText>
      {user?.photo ? <IonAvatar><IonImg src={user.photo} alt=""/></IonAvatar> :
        <IonIcon icon={personCircleOutline} aria-hidden="true"/>}
      <IonIcon className="account-chevron" icon={chevronDownOutline} aria-hidden="true"/>
    </IonButton>
    <IonPopover ref={menu} trigger={trigger} side="bottom" alignment="end" aria-label="Cuenta"
      onWillPresent={() => setExpanded(true)} onDidDismiss={event => {
        setExpanded(false);
        if (event.detail.role === "profile") setProfile(true);
        if (event.detail.role === "password") setPassword(true);
        if (event.detail.role === "logout") setLogout(true);
      }}>
      <IonList lines="none">
        <IonItem button detail={false} onClick={() => menu.current?.dismiss(null, "profile")}>
          <IonIcon slot="start" icon={personCircleOutline}/><IonLabel>Mi perfil</IonLabel>
        </IonItem>
        <IonItem button disabled={busy} lines="none" detail={false} onClick={() => menu.current?.dismiss(null, "password")}>
          <IonIcon slot="start" icon={keyOutline}/><IonLabel>Cambiar contraseña</IonLabel>
        </IonItem>
        <IonItem button disabled={busy} lines="none" detail={false} onClick={() => menu.current?.dismiss(null, "logout")}>
          <IonIcon slot="start" icon={logOutOutline}/><IonLabel>Cerrar sesión</IonLabel>
        </IonItem>
      </IonList>
    </IonPopover>
    {profile && user && <ProfileEditor user={user} close={()=>setProfile(false)}
      done={()=>{setProfile(false);setMessage("Perfil actualizado.");}}/>}
    <IonAlert isOpen={logout} header="Cerrar sesión" buttons={[
      {text:"En este dispositivo", role:"device"}, {text:"En todos los dispositivos", role:"all"},
      {text:"Cancelar", role:"cancel"},
    ]} onDidDismiss={e => {
      setLogout(false);
      if (["device", "all"].includes(e.detail.role ?? "")) exit(e.detail.role === "all");
    }}/>
    {password && <Editor title="Cambiar contraseña" confirm="Guardar" busy={busy} error={error} close={close} submit={change}>
      <IonText>Al guardar, se cerrará tu sesión en los demás dispositivos.</IonText>
      <IonInput className="ion-margin-top" label="Contraseña actual" type="password" fill="outline" labelPlacement="stacked"
        autocomplete="current-password" value={current} onIonInput={e => setCurrent(e.detail.value ?? "")}/>
      <IonInput className="ion-margin-top" label="Nueva contraseña" type="password" fill="outline" labelPlacement="stacked"
        autocomplete="new-password" value={next} onIonInput={e => setNext(e.detail.value ?? "")}/>
      <IonInput className="ion-margin-top" label="Repite la nueva contraseña" type="password" fill="outline" labelPlacement="stacked"
        autocomplete="new-password" value={repeat} onIonInput={e => setRepeat(e.detail.value ?? "")}/>
    </Editor>}
    <IonToast isOpen={!!message} message={message} duration={4500} onDidDismiss={() => setMessage("")}/>
  </>;
}
