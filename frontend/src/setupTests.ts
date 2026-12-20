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

// jsdom does not present Ionic overlays. Mount their children for unit tests.
import { createElement, type ReactNode } from "react";
import { vi } from "vitest";

vi.mock("@ionic/react", async importOriginal => ({
  ...await importOriginal<typeof import("@ionic/react")>(),
  IonModal: ({ children }: { children: ReactNode }) => createElement("div", { role: "dialog" }, children),
}));
