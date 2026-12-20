import { change, control } from "../ionicTest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Services from "./Services";
import * as api from "../services/serviceServices";

vi.mock("../services/serviceServices");

const item = {
  id: 1, name: "Prueba de novia", description: null, default_duration: 90,
  default_price: "50.00", default_deposit: "5.00", is_active: true, is_deleted: false,
};

beforeEach(() => {
  vi.mocked(api.getServices).mockResolvedValue([item]);
  render(<Services/>);
});

afterEach(() => { cleanup(); vi.resetAllMocks(); });

test("cancelar la edición no arrastra los datos al alta", async () => {
  fireEvent.click(await screen.findByText("Editar"));
  expect(control("Nombre del servicio")).toHaveProperty("value", item.name);
  fireEvent.click(screen.getByText("Cancelar"));
  fireEvent.click(screen.getByText("Añadir servicio"));
  expect(control("Nombre del servicio")).toHaveProperty("value", "");
  change("Nombre del servicio", "Consulta");
  change("Precio (€)", "0,00");
  fireEvent.click(screen.getByText("Guardar"));
  await waitFor(() => expect(api.saveService).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Consulta", default_price: "0.00", default_deposit: "0" }), undefined));
});

test("avisa si la señal supera el precio", async () => {
  fireEvent.click(await screen.findByText("Editar"));
  change("Señal (€)", "51");
  fireEvent.click(screen.getByText("Guardar"));
  expect(screen.getByRole("alert")).toHaveTextContent("La señal supera el precio");
  expect(api.saveService).not.toHaveBeenCalled();
});

test("eliminar requiere confirmación", async () => {
  fireEvent.click(await screen.findByLabelText("Eliminar " + item.name));
  expect(api.deleteService).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("Eliminar"));
  await waitFor(() => expect(api.deleteService).toHaveBeenCalledWith(item.id));
});

test("recuperar desde la papelera permite elegir otro nombre", async () => {
  await screen.findByText("Editar");
  vi.mocked(api.getServices).mockResolvedValueOnce([{ ...item, is_deleted: true }]);
  change("Filtrar servicios", "Papelera");
  fireEvent.click(await screen.findByText("Recuperar"));
  change("Nombre del servicio", "Prueba clásica");
  fireEvent.click(within(screen.getByRole("dialog")).getByText("Recuperar"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(api.restoreService).toHaveBeenCalledWith(item.id, "Prueba clásica"));
});
