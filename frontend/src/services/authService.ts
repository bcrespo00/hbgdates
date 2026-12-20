
import { LoginRequest, LoginResponse } from "../models/Auth";
import { apiFetch } from "./api";

export function login(credentials: LoginRequest): Promise<LoginResponse> {
  return apiFetch<LoginResponse>("/token/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(credentials),
  });
}
