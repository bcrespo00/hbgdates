const API_URL = import.meta.env.VITE_PUBLIC_API_URL;
export class ApiError extends Error {
  constructor(public status: number, public details: Record<string, string[] | string>) {
    super(`Error HTTP: ${status}`);
  }
}
export async function apiFetch<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const isLogin = endpoint === "/token/";
  let accessToken = isLogin ? null : localStorage.getItem("access_token");

  const makeRequest = (token: string | null) => {
    return fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        ...options.headers,
        ...(token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {}),
      },
    });
  };

  let response = await makeRequest(accessToken);

  // Access token expirado
  if (!isLogin && response.status === 401) {
    accessToken = await refreshAccessToken();

    // No se pudo renovar
    if (!accessToken) {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");

      window.location.href = "/login";

      throw new Error("Sesión expirada");
    }

    // Reintentamos la petición original
    response = await makeRequest(accessToken);
  }

  if (!response.ok) {
    throw new ApiError(response.status, await response.json().catch(() => ({})));
  }

  return response.status === 204 ? (undefined as T) : response.json();
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem("refresh_token");

  if (!refreshToken) {
    return null;
  }

  const response = await fetch(`${API_URL}/token/refresh/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      refresh: refreshToken,
    }),
  });

  if (!response.ok) {
    return null;
  }

  const data = await response.json();

  localStorage.setItem("access_token", data.access);

  return data.access;
}
