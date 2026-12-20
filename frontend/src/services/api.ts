import type { LoginResponse } from "../models/Auth";

const API_URL = import.meta.env.VITE_PUBLIC_API_URL;
export class ApiError extends Error {
  constructor(public status: number, public details: Record<string, string[] | string>) {
    super(`Error HTTP: ${status}`);
  }
}

export function sessionStore() {
  return sessionStorage.getItem("refresh_token") || sessionStorage.getItem("access_token")
    ? sessionStorage : localStorage;
}

export function clearSession(store = sessionStore()) {
  store.removeItem("access_token");
  store.removeItem("refresh_token");
}

export function persistSession(pair: LoginResponse, remember: boolean) {
  clearSession(sessionStorage);
  clearSession(localStorage);
  const store = remember ? localStorage : sessionStorage;
  store.setItem("access_token", pair.access);
  store.setItem("refresh_token", pair.refresh);
}

const renewals = new Map<string, Promise<string | null>>();

function renew(refresh: string) {
  const running = renewals.get(refresh);
  if (running) return running;
  const task = fetch(API_URL + "/token/refresh/", {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({refresh}),
  }).then(async response => {
    if (response.status === 401 || response.status === 400) return null;
    if (!response.ok) throw new ApiError(response.status, {});
    const {access} = await response.json();
    if (!access) throw new Error("Respuesta de sesión no válida.");
    return String(access);
  }).finally(() => renewals.delete(refresh));
  renewals.set(refresh, task);
  return task;
}

export async function apiFetch<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const login = endpoint === "/token/";
  const store = sessionStore();
  const refresh = store.getItem("refresh_token");
  const original = login ? null : store.getItem("access_token");
  const current = () => store === sessionStore() && refresh === store.getItem("refresh_token");
  const request = (token: string | null) => {
    const headers = new Headers(options.headers);
    if (token) headers.set("Authorization", "Bearer " + token);
    return fetch(API_URL + endpoint, {...options, headers});
  };
  let response = await request(original);
  if (!login && response.status === 401 && current()) {
    const latest = store.getItem("access_token");
    const access = latest !== original ? latest : refresh ? await renew(refresh) : null;
    if (access && current()) {
      store.setItem("access_token", access);
      response = await request(access);
    }
    if (response.status === 401 && current()) {
      clearSession(store);
      window.dispatchEvent(new Event("hbg:expired"));
    }
  }
  if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => ({})));
  return response.status === 204 ? (undefined as T) : response.json();
}
