import {
  IonButton, IonButtons, IonCheckbox, IonContent, IonFooter, IonHeader, IonInput,
  IonModal, IonSelect, IonSelectOption, IonText, IonTextarea, IonTitle, IonToolbar,
} from "@ionic/react";
import { useState, type ReactNode } from "react";

type Value = string | number | boolean | null | undefined;

export function useFields(readOnly = false) {
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const change = (key: string, value: string | boolean) =>
    setValues(previous => ({ ...previous, [key]: value }));
  function field(name: string, label: string, initial: Value, config: {
    type?: "email" | "tel" | "number" | "text";
    max?: number; required?: boolean; decimal?: boolean; multiline?: boolean;
    choices?: Record<string, string>;
  } = {}) {
    const value = String(values[name] ?? initial ?? "");
    const props = { name, label, value, disabled: readOnly, required: config.required,
      fill: "outline" as const, labelPlacement: "stacked" as const, className: "ion-margin-top" };
    if (config.choices) return (
      <IonSelect {...props} placeholder="Selecciona una opción" cancelText="Cancelar" okText="Aceptar"
        onIonChange={e => change(name, e.detail.value)}>
        {Object.entries(config.choices).map(([key, text]) =>
          <IonSelectOption key={key} value={key}>{text}</IonSelectOption>)}
      </IonSelect>
    );
    if (config.multiline) return <IonTextarea {...props} rows={2} autoGrow
      onIonInput={e => change(name, e.detail.value ?? "")}/>;
    return <IonInput {...props} type={config.type ?? "text"} maxlength={config.max}
      inputmode={config.decimal ? "decimal" : undefined}
      min={config.type === "number" ? 0 : undefined} step={config.type === "number" ? "15" : undefined}
      onIonInput={e => change(name, e.detail.value ?? "")}/>;
  }
  function check(name: string, label: string, initial: boolean) {
    return <IonCheckbox className="ion-margin-top" disabled={readOnly} labelPlacement="end"
      checked={Boolean(values[name] ?? initial)} onIonChange={e => change(name, e.detail.checked)}>
      {label}
    </IonCheckbox>;
  }
  return { field, check, values };
}

type Props = {
  title: string; busy: boolean; error: string; confirm?: string; danger?: boolean;
  close: () => void; submit: () => void; children: ReactNode;
};

export default function Editor({title, busy, error, confirm, danger, close, submit, children}: Props) {
  return (
    <IonModal isOpen aria-label={title} canDismiss={!busy} onDidDismiss={close}>
      <IonHeader><IonToolbar><IonTitle>{title}</IonTitle></IonToolbar></IonHeader>
      <IonContent className="ion-padding">
        <form onSubmit={event => { event.preventDefault(); submit(); }}>
          {children}
        </form>
      </IonContent>
      <IonFooter>
        {error && <IonToolbar><IonText color="danger" role="alert" className="ion-padding-horizontal">{error}</IonText></IonToolbar>}
        <IonToolbar>
          <IonButtons slot="start"><IonButton disabled={busy} onClick={close}>{confirm ? "Cancelar" : "Cerrar ficha"}</IonButton></IonButtons>
          {confirm && <IonButtons slot="end"><IonButton fill="solid" color={danger ? "danger" : "primary"}
            disabled={busy} onClick={submit}>{busy ? "Procesando…" : confirm}</IonButton></IonButtons>}
        </IonToolbar>
      </IonFooter>
    </IonModal>
  );
}
