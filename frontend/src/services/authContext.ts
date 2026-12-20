import { createContext, useContext } from "react";
import type { LoginRequest } from "../models/Auth";

export type Profile = {id: number; name: string; photo: string | null};
export const AuthContext = createContext<{
  user: Profile | null;
  signIn: (credentials: LoginRequest, remember: boolean) => Promise<void>;
  signOut: (all: boolean) => Promise<void>;
} | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("Falta AuthProvider");
  return context;
}
