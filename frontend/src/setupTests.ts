// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom/extend-expect';

// Mock matchmedia
window.matchMedia = window.matchMedia || function() {
  return {
      matches: false,
      addListener: function() {},
      removeListener: function() {}
  };
};

// jsdom does not hydrate Ionic web components. Cypress exercises the actual controls.
import { createElement, type ReactNode } from "react";
import { vi } from "vitest";

vi.mock("@ionic/react", async importOriginal => {
  type Props = {
    label?: string; "aria-label"?: string; value?: string; type?: string; children?: ReactNode;
    onIonInput?: (event: { detail: { value: string } }) => void;
    onIonChange?: (event: { detail: { value: string } }) => void;
  };
  function input(p: Props) {
    return createElement("input", {
      "aria-label": p.label ?? p["aria-label"], type: p.type, value: p.value,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) =>
        (p.onIonInput ?? p.onIonChange)?.({ detail: { value: event.target.value } }),
    });
  }
  return {
    ...await importOriginal<typeof import("@ionic/react")>(),
    IonModal: ({ children }: Props) => createElement("div", { role: "dialog" }, children),
    IonInput: (props: Props) => createElement("div", {}, input(props), props.children),
    IonSearchbar: input,
    IonSelect: input,
    IonSegment: input,
  };
});
