import { fireEvent } from "@testing-library/react";

export function control(label: string) {
  const target = document.querySelector<HTMLElement>(`[label="${label}"],[aria-label="${label}"]`);
  if (!target) throw new Error("No se encontró " + label);
  return target;
}

export function change(label: string, value: string) {
  const target = control(label);
  const event = target.matches("ion-select,ion-segment") ? "ionChange" : "ionInput";
  fireEvent(target, new CustomEvent(event, { detail: { value }, bubbles: true }));
}
