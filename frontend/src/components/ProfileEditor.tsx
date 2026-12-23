import { IonAvatar, IonButton, IonIcon, IonImg, IonInput, IonItem, IonLabel, IonNote } from "@ionic/react";
import { personCircleOutline } from "ionicons/icons";
import { useEffect, useRef, useState } from "react";
import { apiFetch, ApiError } from "../services/api";
import { type Profile, useAuth } from "../services/authContext";
import Editor from "./Editor";

const input = {className:"ion-margin-top", fill:"outline", labelPlacement:"stacked"} as const;

export default function ProfileEditor({user, close, done}: {user:Profile; close:()=>void; done:()=>void}) {
  const {updateProfile} = useAuth();
  const picker = useRef<HTMLInputElement>(null);
  const [first, setFirst] = useState(user.first_name ?? "");
  const [last, setLast] = useState(user.last_name ?? "");
  const [phone, setPhone] = useState(user.phone_number ?? "");
  const [birth, setBirth] = useState(user.birth_date ?? "");
  const [file, select] = useState<File>();
  const [removed, remove] = useState(false);
  const [preview, show] = useState("");
  const [busy, saving] = useState(false);
  const [error, warn] = useState("");
  const photo = removed ? null : preview || user.photo;

  useEffect(()=>{
    const url = file ? URL.createObjectURL(file) : "";
    show(url);
    return ()=>{if(url) URL.revokeObjectURL(url);};
  },[file]);

  function choose(next?:File) {
    if(!next) return;
    if(!["image/jpeg","image/png","image/webp"].includes(next.type) || next.size>5*1024*1024)
      return warn("Selecciona una imagen JPG, PNG o WebP de hasta 5 MB.");
    warn("");
    remove(false);
    select(next);
  }

  async function submit() {
    if(busy) return;
    const body = new FormData();
    const values = {first_name:first.trim(),last_name:last.trim(),phone_number:phone.trim(),birth_date:birth};
    for(const field of Object.keys(values) as (keyof typeof values)[]) {
      if(values[field] !== (user[field] ?? "")) body.append(field,values[field]);
    }
    if(file) body.append("profile_picture",file);
    if(removed && user.photo) body.append("remove_photo","true");
    if(!Array.from(body.keys()).length) return close();
    saving(true);
    warn("");
    try {
      updateProfile(await apiFetch<Profile>("/me/",{method:"PATCH",body}));
      done();
    } catch(e) {
      warn(e instanceof ApiError && e.status===400 ? Object.values(e.details).flat().join(" ") :
        "No se pudo actualizar tu perfil. Vuelve a intentarlo.");
    } finally { saving(false); }
  }

  return <Editor title="Mi perfil" close={close} submit={submit} confirm="Guardar" busy={busy} error={error}>
    <IonItem lines="none">
      {photo ? <IonAvatar slot="start"><IonImg src={photo} alt="Foto de perfil"/></IonAvatar> :
        <IonIcon slot="start" icon={personCircleOutline} size="large"/>}
      <IonLabel className="ion-text-wrap">
        <IonButton type="button" disabled={busy} onClick={()=>picker.current?.click()}>{photo?"Cambiar foto":"Subir foto"}</IonButton>
        {photo && <IonButton type="button" disabled={busy} fill="clear" color="danger"
          onClick={()=>{select(undefined);remove(true);warn("");}}>Quitar foto</IonButton>}
      </IonLabel>
    </IonItem>
    <input hidden ref={picker} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Foto de perfil"
      onChange={e=>{choose(e.target.files?.[0]);e.target.value="";}}/>
    <IonNote>JPG, PNG o WebP · Hasta 5 MB y 25 megapíxeles</IonNote>
    <IonInput {...input} label="Nombre" autocomplete="given-name" maxlength={150} value={first} onIonInput={e=>setFirst(e.detail.value??"")}/>
    <IonInput {...input} label="Apellidos" autocomplete="family-name" maxlength={150} value={last} onIonInput={e=>setLast(e.detail.value??"")}/>
    <IonInput {...input} label="Teléfono" type="tel" autocomplete="tel" maxlength={20} value={phone} onIonInput={e=>setPhone(e.detail.value??"")}/>
    <IonInput {...input} label="Fecha de nacimiento" type="date" max={new Date().toISOString().slice(0,10)}
      value={birth} onIonChange={e=>setBirth(e.detail.value??"")}/>
  </Editor>;
}
