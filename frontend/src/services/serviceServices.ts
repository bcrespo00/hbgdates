import { CreateService, Service } from "../models/Service";
import { apiFetch } from "./api";

const token = localStorage.getItem("access_token");

export function getServices(): Promise<Service[]> {
  return apiFetch<Service[]>("/services/");
}
export function createServices(service: CreateService): Promise<Service> {
  return apiFetch<Service>("/services/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(service),
  });
}

export function editServices(service: Service): Promise<Service> {
  return apiFetch<Service>("/services/", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(service),
  });
}
