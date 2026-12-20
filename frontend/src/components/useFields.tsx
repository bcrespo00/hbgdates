import { IonCheckbox, IonInput, IonSelect, IonSelectOption, IonTextarea } from "@ionic/react";
import { useState } from "react";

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
