import type { CreateService, Service } from "../models/Service";
import { apiFetch } from "./api";

export function getServices(scope: "catalog" | "available" | "deleted" = "available") {
  return apiFetch<Service[]>(`/services/?scope=${scope}`);
}

export function saveService(data: CreateService, id?: number) {
  return apiFetch<Service>("/services/", {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...data, id }),
  });
}

export function deleteService(id: number) {
  return apiFetch<void>(`/services/${id}/archive/`, { method: "DELETE" });
}

export function restoreService(id: number, name: string) {
  return apiFetch<Service>(`/services/${id}/archive/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
}
