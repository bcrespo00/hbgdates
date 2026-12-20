import { afterEach, expect, test, vi } from "vitest";
import { apiFetch, persistSession } from "./api";

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.unstubAllGlobals();
});

test("varias peticiones comparten la renovación de sesión", async () => {
  persistSession({access:"old", refresh:"renew"}, true);
  let renewals = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith("/token/refresh/")) {
      renewals++;
      return Response.json({access:"new"});
    }
    const token = new Headers(options.headers).get("Authorization");
    return token === "Bearer new" ? Response.json({ok:true}) : new Response(null,{status:401});
  }));
  const result = await Promise.all([apiFetch("/me/"), apiFetch("/customers/")]);
  expect(result).toEqual([{ok:true},{ok:true}]);
  expect(renewals).toBe(1);
  expect(localStorage.getItem("access_token")).toBe("new");
  expect(sessionStorage.getItem("access_token")).toBeNull();
});

test("una incidencia del servidor conserva la sesión temporal", async () => {
  persistSession({access:"old",refresh:"renew"},false);
  vi.stubGlobal("fetch",vi.fn().mockResolvedValueOnce(new Response(null,{status:401}))
    .mockResolvedValueOnce(new Response(null,{status:503})));
  await expect(apiFetch("/me/")).rejects.toMatchObject({status:503});
  expect(sessionStorage.getItem("refresh_token")).toBe("renew");
  expect(localStorage.getItem("refresh_token")).toBeNull();
});

test("la renovación rechazada elimina las credenciales y notifica la caducidad", async () => {
  persistSession({access:"old",refresh:"renew"},true);
  const expired = vi.fn();
  window.addEventListener("hbg:expired", expired, {once:true});
  vi.stubGlobal("fetch",vi.fn().mockImplementation(async () => new Response(null,{status:401})));
  await expect(apiFetch("/me/")).rejects.toMatchObject({status:401});
  expect(expired).toHaveBeenCalledOnce();
  expect(localStorage.getItem("access_token")).toBeNull();
  expect(localStorage.getItem("refresh_token")).toBeNull();
});
