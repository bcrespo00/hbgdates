import type { User } from "../models/User";
import { apiFetch } from "./api";

export function getUsers(): Promise<User[]> {
  return apiFetch<User[]>("/users/");
}
