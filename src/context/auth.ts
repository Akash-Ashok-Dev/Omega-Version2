import { createContext, useContext } from "react";

export type AuthAccount = {
  id: string;
  name: string;
  email: string;
  mobileNumber: string;
  department: string;
  college: string;
  createdAt?: string;
};

export type AuthContextValue = {
  account: AuthAccount | null;
  token: string | null;
  authOpen: boolean;
  openAuth: () => void;
  closeAuth: () => void;
  authenticate: (account: AuthAccount, token: string) => void;
  signOut: () => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
