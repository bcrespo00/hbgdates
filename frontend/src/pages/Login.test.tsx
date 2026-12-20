import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import Login from "./Login";
import Appointments from "./Appointments";
import Locations from "./Locations";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function openLogin() {
  render(
    <MemoryRouter initialEntries={["/login"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/appointments" element={<Appointments />} />
      </Routes>
    </MemoryRouter>
  );
  fireEvent.change(screen.getByLabelText("Nombre de usuario"), { target: { value: "demo" } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "test" } });
}

test("permite mostrar la contraseña y avisa sin intentar renovar una sesión fallida", async () => {
  localStorage.setItem("refresh_token", "old");
  const request = vi.fn().mockResolvedValue(new Response("{}", { status: 401 }));
  vi.stubGlobal("fetch", request);
  openLogin();
  fireEvent.click(screen.getByLabelText("Mostrar contraseña"));
  expect(screen.getByLabelText("Contraseña")).toHaveProperty("type", "text");
  fireEvent.click(screen.getByLabelText("Ocultar contraseña"));
  expect(screen.getByLabelText("Contraseña")).toHaveProperty("type", "password");
  fireEvent.submit(screen.getByText("Entrar").closest("form")!);
  expect(await screen.findByRole("alert")).toHaveTextContent("Usuario o contraseña incorrectos");
  expect(request).toHaveBeenCalledTimes(1);
});

test("el inicio correcto abre Mis citas", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ access: "a", refresh: "r" }))));
  openLogin();
  fireEvent.submit(screen.getByText("Entrar").closest("form")!);
  expect(await screen.findByRole("heading", { name: "Mis citas" })).toBeVisible();
  expect(localStorage.getItem("access_token")).toBe("a");
  expect(localStorage.getItem("refresh_token")).toBe("r");
});

test("Ubicaciones busca por ciudad y filtra por tipo", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify([
    { id: 1, name: "Casa familiar", kind: "HOME", address: "Mayor 1", city: "Ávila", province: "Ávila", postal_code: "05001" },
  ]))));
  render(<Locations />);
  expect(await screen.findByText("Casa familiar")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Buscar ubicaciones"), { target: { value: "avila" } });
  expect(screen.getByText("Casa familiar")).toBeVisible();
  fireEvent.change(screen.getByLabelText("Filtrar por tipo"), { target: { value: "HOTEL" } });
  expect(screen.getByText("No hay coincidencias.")).toBeVisible();
});
