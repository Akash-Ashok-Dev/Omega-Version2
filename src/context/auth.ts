import { createContext, useContext } from "react";

import type { AmbassadorProfile } from "@/lib/ambassadors";

export type AuthAccount = {
  id: string;
  name: string;
  email: string;
  mobileNumber: string;
  department: string;
  college: string;
  yearOfStudy: string;
  createdAt?: string;
};

export type AuthContextValue = {
  account: AuthAccount | null;
  token: string | null;
  authOpen: boolean;
  ambassador: AmbassadorProfile | null;
  ambassadorOpen: boolean;
  openAuth: () => void;
  closeAuth: () => void;
  openAmbassador: () => void;
  closeAmbassador: () => void;
  authenticate: (account: AuthAccount, token: string) => void;
  setAmbassador: (ambassador: AmbassadorProfile | null) => void;
  refreshAmbassador: () => Promise<void>;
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
