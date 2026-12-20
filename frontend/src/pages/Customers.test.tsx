import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import Customers from "./Customers";
import { apiFetch } from "../services/api";

vi.mock("../services/api", async importOriginal => ({
  ...await importOriginal<typeof import("../services/api")>(), apiFetch: vi.fn(),
}));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

test("la piel se guarda sin filtrar el listado ni asociar ubicaciones", async () => {
  vi.mocked(apiFetch).mockResolvedValue([]);
  render(<Customers/>);
  expect(screen.queryByLabelText(/Filtrar por tipo de piel/)).toBeNull();
  fireEvent.click(screen.getByText("Añadir clienta"));
  expect(screen.queryByText(/ubicaci/i)).toBeNull();
  fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Ana" } });
  fireEvent.change(screen.getByLabelText("Apellidos"), { target: { value: "Gil" } });
  fireEvent.change(screen.getByLabelText("Tipo de piel"), { target: { value: "DRY" } });
  fireEvent.click(screen.getByText("Guardar"));
  await waitFor(() => expect(apiFetch).toHaveBeenCalledWith("/customers/", expect.anything()));
  const request = vi.mocked(apiFetch).mock.calls.find(([url]) => url === "/customers/");
  const data = JSON.parse(String(request?.[1]?.body));
  expect(data.skin_type).toBe("DRY");
  expect(data).not.toHaveProperty("places");
  expect(vi.mocked(apiFetch).mock.calls.every(([url]) => url.startsWith("/customers/"))).toBe(true);
});
